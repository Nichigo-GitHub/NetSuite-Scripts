/**
 * @NApiVersion 2.1
 * @NScriptType ClientScript
 */
define([
    'N/currentRecord',
    'N/record',
    'N/search',
    'N/log'
], function (currentRecord, record, search, log) {

    var DETAIL_RECORD_TYPE = 'customrecord1027';
    var PARENT_RECORD_TYPE = 'customrecordpurchase_order_drs';
    var QUEUE_RECORD_TYPE = 'customrecord_sfli_po_drs_queue';

    var TARGET_SUBSIDIARY = '14';

    var fieldIdsToCheck = [
        'custrecord541', 'custrecord542', 'custrecord543', 'custrecord544',
        'custrecord545', 'custrecord546', 'custrecord547', 'custrecord548',
        'custrecord549', 'custrecord550', 'custrecord551', 'custrecord552',
        'custrecord553', 'custrecord554', 'custrecord555', 'custrecord556',
        'custrecord557', 'custrecord558', 'custrecord559', 'custrecord560',
        'custrecord561', 'custrecord562', 'custrecord563', 'custrecord564',
        'custrecord565', 'custrecord566', 'custrecord567', 'custrecord568',
        'custrecord569', 'custrecord570', 'custrecord571'
    ];

    /*
     * Converts values to numbers safely.
     */
    function toNumber(value) {
        if (value === null || value === undefined || value === '') {
            return 0;
        }

        var number = Number(value);

        return isFinite(number) ? number : 0;
    }

    /*
     * Returns the total scheduled quantity across
     * all 31 scheduled-day fields.
     */
    function getScheduledTotal(customRecord) {
        return fieldIdsToCheck.reduce(function (total, fieldId) {
            return total + toNumber(
                customRecord.getValue({
                    fieldId: fieldId
                })
            );
        }, 0);
    }

    /*
     * Returns the month name for messages and audit logs.
     */
    function getMonthName(month) {
        var monthNames = [
            'January', 'February', 'March', 'April',
            'May', 'June', 'July', 'August',
            'September', 'October', 'November', 'December'
        ];

        return monthNames[month - 1] || 'Unknown';
    }

    /*
     * Calculates the circular distance from the current month.
     *
     * Examples when currentMonth = November (11):
     *
     * October    = 11 (past)
     * November   = 0  (current)
     * December   = 1  (future)
     * January    = 2  (future)
     */
    function getMonthDistance(month, currentMonth) {
        return (month - currentMonth + 12) % 12;
    }

    /*
     * Sorts past-month records oldest first.
     *
     * Example when currentMonth = December:
     *
     * July -> August -> September -> October ->
     * November -> December -> January -> February
     *
     * This assumes future schedules do not extend
     * more than six months ahead.
     */
    function sortPastMonthsOldestFirst(records, currentMonth) {
        records.sort(function (a, b) {
            var distanceA = getMonthDistance(a.month, currentMonth);
            var distanceB = getMonthDistance(b.month, currentMonth);

            return distanceA - distanceB;
        });

        return records;
    }

    /*
     * Retrieves all monthly detail records for the
     * specified parent DRS and item.
     *
     * No month filter is applied because late receipts
     * must be able to consume outstanding past schedules.
     */
    function getMonthlyDetailRecords(parentRecordId, itemCode) {
        var results = [];

        var detailSearch = search.create({
            type: DETAIL_RECORD_TYPE,
            filters: [
                ['custrecord500', 'anyof', parentRecordId],
                'AND',
                ['custrecord538', 'is', itemCode]
            ],
            columns: [
                search.createColumn({
                    name: 'custrecord501'
                }),
                search.createColumn({
                    name: 'internalid'
                })
            ]
        });

        var pagedData = detailSearch.runPaged({
            pageSize: 1000
        });

        pagedData.pageRanges.forEach(function (pageRange) {
            var page = pagedData.fetch({
                index: pageRange.index
            });

            page.data.forEach(function (result) {
                results.push({
                    id: result.getValue({
                        name: 'internalid'
                    }),
                    month: toNumber(
                        result.getValue({
                            name: 'custrecord501'
                        })
                    )
                });
            });
        });

        return results;
    }

    /*
     * Loads a monthly detail record.
     */
    function loadDetailRecord(detailId) {
        return record.load({
            type: DETAIL_RECORD_TYPE,
            id: detailId,
            isDynamic: false
        });
    }

    /*
     * Builds an allocation plan without modifying records.
     *
     * The returned remainingQuantity represents the
     * quantity that could not be allocated.
     */
    function getAllocationPlan(monthlyRecords, requestedQuantity) {
        var remainingQuantity = requestedQuantity;
        var allocationPlan = [];

        monthlyRecords.forEach(function (monthlyRecord) {
            if (remainingQuantity <= 0) {
                return;
            }

            var customRecord = loadDetailRecord(monthlyRecord.id);
            var scheduledQuantity = getScheduledTotal(customRecord);

            if (scheduledQuantity <= 0) {
                return;
            }

            var quantityToConsume = Math.min(
                remainingQuantity,
                scheduledQuantity
            );

            allocationPlan.push({
                id: monthlyRecord.id,
                month: monthlyRecord.month,
                quantity: quantityToConsume
            });

            remainingQuantity -= quantityToConsume;
        });

        return {
            allocations: allocationPlan,
            remainingQuantity: remainingQuantity
        };
    }

    /*
     * Applies an approved allocation to a monthly detail record.
     *
     * Deduction order follows the 31 scheduled-day fields.
     *
     * If all scheduled quantities are consumed, the detail
     * record is permanently deleted.
     */
    function applyAllocation(allocation) {
        var customRecord = loadDetailRecord(allocation.id);

        var previousBal = toNumber(
            customRecord.getValue({
                fieldId: 'custrecord540'
            })
        );

        var remainingToDeduct = allocation.quantity;

        // Preserve the previous PO balance.
        customRecord.setValue({
            fieldId: 'custrecord780',
            value: previousBal
        });

        // Deduct scheduled quantities in day-field order.
        fieldIdsToCheck.some(function (fieldId) {
            var fieldValue = toNumber(
                customRecord.getValue({
                    fieldId: fieldId
                })
            );

            if (fieldValue <= 0 || remainingToDeduct <= 0) {
                return false;
            }

            var deduction = Math.min(
                fieldValue,
                remainingToDeduct
            );

            customRecord.setValue({
                fieldId: fieldId,
                value: fieldValue - deduction
            });

            remainingToDeduct -= deduction;

            return remainingToDeduct <= 0;
        });

        if (remainingToDeduct > 0) {
            throw new Error(
                'Unable to deduct the complete allocation from monthly ' +
                'DRS record ' + allocation.id +
                '. Remaining quantity: ' + remainingToDeduct
            );
        }

        var newPObal = Math.max(
            0,
            previousBal - allocation.quantity
        );

        var newSum = getScheduledTotal(customRecord);

        customRecord.setValue({
            fieldId: 'custrecord540',
            value: newPObal
        });

        customRecord.setValue({
            fieldId: 'custrecord775',
            value: Math.max(
                0,
                newPObal - newSum
            )
        });

        /*
         * Delete the detail record once all scheduled-day
         * quantities have been consumed.
         */
        if (newSum <= 0) {
            record.delete({
                type: DETAIL_RECORD_TYPE,
                id: allocation.id
            });

            log.audit({
                title: 'Monthly DRS Detail Deleted',
                details: {
                    detailRecordId: allocation.id,
                    month: getMonthName(allocation.month),
                    consumedQuantity: allocation.quantity,
                    previousPOBalance: previousBal,
                    newPOBalance: newPObal
                }
            });

        } else {
            customRecord.save();

            log.audit({
                title: 'Monthly DRS Detail Updated',
                details: {
                    detailRecordId: allocation.id,
                    month: getMonthName(allocation.month),
                    consumedQuantity: allocation.quantity,
                    remainingScheduledQuantity: newSum,
                    previousPOBalance: previousBal,
                    newPOBalance: newPObal
                }
            });
        }
    }

    /*
     * Creates a queue record when the parent DRS
     * is currently locked.
     */
    function createQueueRecord(
        vendor,
        customer,
        purchaseOrderId,
        itemCode,
        quantity
    ) {
        var queueRecord = record.create({
            type: QUEUE_RECORD_TYPE,
            isDynamic: false
        });

        queueRecord.setValue({
            fieldId: 'custrecord_queue_vendor',
            value: vendor
        });

        queueRecord.setValue({
            fieldId: 'custrecord_queue_customer',
            value: customer
        });

        queueRecord.setValue({
            fieldId: 'custrecord_queue_po',
            value: purchaseOrderId
        });

        queueRecord.setValue({
            fieldId: 'custrecord_queue_item',
            value: itemCode
        });

        queueRecord.setValue({
            fieldId: 'custrecord_queue_quantity',
            value: quantity
        });

        return queueRecord.save();
    }

    /*
     * Splits monthly records into:
     *
     * 1. Past months: oldest first
     * 2. Current month
     * 3. Future months: nearest first
     *
     * The six-month future scheduling limit means
     * distances 1-6 are future months and distances 7-11
     * are past months.
     */
    function categorizeMonthlyRecords(monthlyRecords, currentMonth) {
        var pastMonthRecords = [];
        var currentMonthRecords = [];
        var futureMonthRecords = [];

        monthlyRecords.forEach(function (monthlyRecord) {
            var distance = getMonthDistance(
                monthlyRecord.month,
                currentMonth
            );

            if (distance === 0) {
                currentMonthRecords.push(monthlyRecord);

            } else if (distance >= 1 && distance <= 6) {
                futureMonthRecords.push(monthlyRecord);

            } else {
                pastMonthRecords.push(monthlyRecord);
            }
        });

        // Oldest past month first.
        sortPastMonthsOldestFirst(
            pastMonthRecords,
            currentMonth
        );

        // Nearest future month first.
        futureMonthRecords.sort(function (a, b) {
            return getMonthDistance(a.month, currentMonth) -
                getMonthDistance(b.month, currentMonth);
        });

        return {
            past: pastMonthRecords,
            current: currentMonthRecords,
            future: futureMonthRecords
        };
    }

    /*
     * Calculates the total quantity allocated to a
     * particular month category.
     */
    function getAllocatedQuantity(allocations, currentMonth, category) {
        return allocations.reduce(function (total, allocation) {
            var distance = getMonthDistance(
                allocation.month,
                currentMonth
            );

            if (category === 'past' && distance > 6) {
                return total + allocation.quantity;
            }

            if (category === 'current' && distance === 0) {
                return total + allocation.quantity;
            }

            if (
                category === 'future' &&
                distance >= 1 &&
                distance <= 6
            ) {
                return total + allocation.quantity;
            }

            return total;
        }, 0);
    }

    /*
     * Main Item Receipt save validation.
     */
    function saveRecord(context) {
        var itemReceipt = currentRecord.get();

        try {
            // Only process new Item Receipts.
            if (itemReceipt.id) {
                return true;
            }

            var subsidiary = itemReceipt.getValue({
                fieldId: 'subsidiary'
            });

            if (String(subsidiary) !== TARGET_SUBSIDIARY) {
                return true;
            }

            var vendor = itemReceipt.getText({
                fieldId: 'entity'
            });

            var customer = itemReceipt.getValue({
                fieldId: 'custbody41'
            });

            var poIdText = itemReceipt.getText({
                fieldId: 'createdfrom'
            });

            var purchaseOrderId = poIdText
                ? poIdText.split('#')[1]
                : '';

            if (!vendor || !purchaseOrderId) {
                return true;
            }

            var currentMonth = new Date().getMonth() + 1;

            /*
             * Build the received item quantities.
             * Multiple receipt lines for the same item
             * are combined into one total.
             */
            var itemDetails = {};

            var itemCount = itemReceipt.getLineCount({
                sublistId: 'item'
            });

            for (var i = 0; i < itemCount; i++) {
                var itemReceive = itemReceipt.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'itemreceive',
                    line: i
                });

                if (!itemReceive) {
                    continue;
                }

                var itemCode = itemReceipt.getSublistText({
                    sublistId: 'item',
                    fieldId: 'itemname',
                    line: i
                });

                var quantity = toNumber(
                    itemReceipt.getSublistValue({
                        sublistId: 'item',
                        fieldId: 'quantity',
                        line: i
                    })
                );

                if (!itemCode || quantity <= 0) {
                    continue;
                }

                itemDetails[itemCode] =
                    (itemDetails[itemCode] || 0) + quantity;
            }

            var itemCodes = Object.keys(itemDetails);

            if (itemCodes.length === 0) {
                return true;
            }

            /*
             * Find matching PO DRS detail records.
             *
             * IMPORTANT:
             * No month filter is applied here.
             *
             * This allows the script to identify the parent
             * DRS even when the only remaining detail records
             * belong to previous or future months.
             */
            var customRecordSearch = search.create({
                type: DETAIL_RECORD_TYPE,
                filters: [
                    ['custrecord695', 'is', vendor],
                    'AND',
                    ['custrecord537', 'is', purchaseOrderId]
                ],
                columns: [
                    'internalid',
                    'custrecord500',
                    'custrecord538',
                    'custrecord501'
                ]
            });

            var searchResults = customRecordSearch.run().getRange({
                start: 0,
                end: 1000
            });

            /*
             * If no PO DRS records exist at all, ask once
             * and allow the user to proceed if approved.
             *
             * No DRS allocation will be performed.
             */
            if (!searchResults || searchResults.length === 0) {
                var confirmPO = window.confirm(
                    'Warning! Please Check with CS Team First\n\n' +
                    'The Purchase Order was not found in any PO DRS.\n\n' +
                    'Do you still want to save this Item Receipt?'
                );

                return confirmPO;
            }

            /*
             * Build the item-to-parent mapping.
             *
             * A parent ID is only added once per item,
             * even if multiple monthly detail records exist.
             */
            var itemParentMap = {};

            searchResults.forEach(function (result) {
                var existingItemCode = result.getValue({
                    name: 'custrecord538'
                });

                if (!itemDetails.hasOwnProperty(existingItemCode)) {
                    return;
                }

                var parentRecordId = result.getValue({
                    name: 'custrecord500'
                });

                if (!itemParentMap[existingItemCode]) {
                    itemParentMap[existingItemCode] = [];
                }

                if (
                    itemParentMap[existingItemCode].indexOf(
                        parentRecordId
                    ) === -1
                ) {
                    itemParentMap[existingItemCode].push(
                        parentRecordId
                    );
                }
            });

            /*
             * Validate that each received item maps to
             * only one parent DRS record.
             */
            for (var checkIndex = 0; checkIndex < itemCodes.length; checkIndex++) {
                var checkItemCode = itemCodes[checkIndex];

                var parentIds = itemParentMap[checkItemCode] || [];

                if (parentIds.length > 1) {
                    window.alert(
                        'More than one parent PO DRS record was found ' +
                        'for item ' + checkItemCode +
                        '. Please contact the CS Team.'
                    );

                    return false;
                }
            }

            /*
             * Prepare allocations and confirmations before
             * changing any DRS records.
             */
            var processingPlans = [];

            for (var itemIndex = 0; itemIndex < itemCodes.length; itemIndex++) {
                var itemCode = itemCodes[itemIndex];

                var matchedQuantity = itemDetails[itemCode];

                var parentIds = itemParentMap[itemCode] || [];

                /*
                 * Item does not exist in the PO DRS.
                 */
                if (parentIds.length === 0) {
                    var confirmMissingItem = window.confirm(
                        'Warning! Please Check with CS Team First\n\n' +
                        'Item ' + itemCode +
                        ' was not found in the PO DRS.\n\n' +
                        'Do you still want to save this Item Receipt?'
                    );

                    if (!confirmMissingItem) {
                        return false;
                    }

                    continue;
                }

                var parentRecordId = parentIds[0];

                var parentRecord = record.load({
                    type: PARENT_RECORD_TYPE,
                    id: parentRecordId,
                    isDynamic: false
                });

                var parentLocked = parentRecord.getValue({
                    fieldId: 'custrecord_in_edit'
                });

                /*
                 * If the parent DRS is locked, defer
                 * allocation through the queue record.
                 */
                if (parentLocked) {
                    processingPlans.push({
                        itemCode: itemCode,
                        quantity: matchedQuantity,
                        parentRecordId: parentRecordId,
                        locked: true
                    });

                    continue;
                }

                /*
                 * Retrieve all monthly detail records
                 * belonging to the same parent and item.
                 */
                var monthlyRecords = getMonthlyDetailRecords(
                    parentRecordId,
                    itemCode
                );

                /*
                 * Categorize schedules into:
                 *
                 * Past -> Current -> Future
                 */
                var categorizedRecords = categorizeMonthlyRecords(
                    monthlyRecords,
                    currentMonth
                );

                /*
                 * 1. Consume all outstanding past-month schedules.
                 *
                 * Oldest past month is consumed first.
                 */
                var pastMonthPlan = getAllocationPlan(
                    categorizedRecords.past,
                    matchedQuantity
                );

                var allocations = pastMonthPlan.allocations;

                var remainingQuantity =
                    pastMonthPlan.remainingQuantity;

                /*
                 * 2. Consume the current month's schedule.
                 */
                var currentMonthPlan = getAllocationPlan(
                    categorizedRecords.current,
                    remainingQuantity
                );

                allocations = allocations.concat(
                    currentMonthPlan.allocations
                );

                remainingQuantity =
                    currentMonthPlan.remainingQuantity;

                /*
                 * 3. If past and current schedules are insufficient,
                 * ask before consuming future-month allocations.
                 */
                if (
                    remainingQuantity > 0 &&
                    categorizedRecords.future.length > 0
                ) {
                    var futureMonthPlan = getAllocationPlan(
                        categorizedRecords.future,
                        remainingQuantity
                    );

                    var futureQuantity =
                        remainingQuantity -
                        futureMonthPlan.remainingQuantity;

                    if (futureQuantity > 0) {
                        var pastQuantity = getAllocatedQuantity(
                            allocations,
                            currentMonth,
                            'past'
                        );

                        var currentQuantity = getAllocatedQuantity(
                            allocations,
                            currentMonth,
                            'current'
                        );

                        var confirmFuture = window.confirm(
                            'Future Month DRS Allocation Required\n\n' +
                            'Item: ' + itemCode + '\n' +
                            'Receipt Quantity: ' + matchedQuantity + '\n\n' +

                            'Past Month Scheduled Quantity Consumed: ' +
                            pastQuantity + '\n' +

                            'Current Month Scheduled Quantity Consumed: ' +
                            currentQuantity + '\n' +

                            'Additional Quantity from Future Months: ' +
                            futureQuantity + '\n\n' +

                            'Do you approve consuming the future months\' ' +
                            'scheduled quantities?'
                        );

                        if (!confirmFuture) {
                            return false;
                        }

                        allocations = allocations.concat(
                            futureMonthPlan.allocations
                        );

                        remainingQuantity =
                            futureMonthPlan.remainingQuantity;
                    }
                }

                /*
                 * 4. If all eligible past, current, and future
                 * schedules are insufficient, ask before allowing
                 * the remaining quantity to go unallocated.
                 */
                if (remainingQuantity > 0) {
                    var confirmExcess = window.confirm(
                        'Warning! Please Check with CS Team First\n\n' +
                        'The Item Receipt quantity for item ' +
                        itemCode +
                        ' exceeds the total available scheduled quantity.\n\n' +

                        'Unallocated Quantity: ' +
                        remainingQuantity +
                        '\n\n' +

                        'Do you still want to save this Item Receipt?'
                    );

                    if (!confirmExcess) {
                        return false;
                    }
                }

                /*
                 * Store the completed allocation plan.
                 * No DRS detail records have been modified yet.
                 */
                processingPlans.push({
                    itemCode: itemCode,
                    quantity: matchedQuantity,
                    parentRecordId: parentRecordId,
                    locked: false,
                    allocations: allocations,
                    unallocatedQuantity: remainingQuantity
                });
            }

            /*
             * Apply the prepared plans.
             */
            processingPlans.forEach(function (plan) {
                /*
                 * Locked parent:
                 * Create a queue record instead of modifying
                 * the monthly DRS detail records.
                 */
                if (plan.locked) {
                    var queueId = createQueueRecord(
                        vendor,
                        customer,
                        purchaseOrderId,
                        plan.itemCode,
                        plan.quantity
                    );

                    log.audit({
                        title: 'PO DRS Queue Created',
                        details: {
                            queueRecordId: queueId,
                            itemCode: plan.itemCode,
                            quantity: plan.quantity,
                            parentRecordId: plan.parentRecordId
                        }
                    });

                    return;
                }

                /*
                 * Apply each approved allocation.
                 */
                plan.allocations.forEach(function (allocation) {
                    applyAllocation(allocation);
                });

                /*
                 * Log the complete allocation summary.
                 */
                log.audit({
                    title: 'DRS Allocation Summary',
                    details: {
                        itemCode: plan.itemCode,
                        receiptQuantity: plan.quantity,
                        parentRecordId: plan.parentRecordId,

                        allocations: plan.allocations.map(function (allocation) {
                            return {
                                detailRecordId: allocation.id,
                                month: getMonthName(allocation.month),
                                quantity: allocation.quantity
                            };
                        }),

                        totalAllocated: plan.allocations.reduce(
                            function (total, allocation) {
                                return total + allocation.quantity;
                            },
                            0
                        ),

                        unallocatedQuantity: plan.unallocatedQuantity
                    }
                });
            });

            return true;

        } catch (e) {
            log.error({
                title: 'Item Receipt DRS Validation Error',
                details: {
                    name: e.name,
                    message: e.message,
                    stack: e.stack
                }
            });

            window.alert(
                'An error occurred while validating or updating the PO DRS.\n\n' +
                e.message +
                '\n\nPlease contact the NetSuite Administrator.'
            );

            return false;
        }
    }

    return {
        saveRecord: saveRecord
    };
});