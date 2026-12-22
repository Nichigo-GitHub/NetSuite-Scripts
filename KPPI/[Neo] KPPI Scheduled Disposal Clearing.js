
/**
 * @NApiVersion 2.1
 * @NScriptType MapReduceScript
 */

define(['N/search', 'N/record', 'N/log'], (search, record, log) => {

    const SEARCH_ID = 'customsearch5747';
    const SUBSIDIARY_ID = 18;
    const ACCOUNT_ID = 321;
    const CUSTOM_FORM_ID = 150;

    const CACHE = {
        bins: Object.create(null),
        lots: Object.create(null)
    };

    /**
     * Extracts the value from a serialized search result.
     * Supports both object format and direct values.
     */
    function getResultValue(row, fieldId) {
        const result = row[fieldId];

        if (result === null || result === undefined) {
            return null;
        }

        if (typeof result === 'object' &&
            Object.prototype.hasOwnProperty.call(result, 'value')) {
            return result.value;
        }

        return result;
    }

    /**
     * Extracts the text from a serialized search result.
     */
    function getResultText(row, fieldId) {
        const result = row[fieldId];

        if (result === null || result === undefined) {
            return '';
        }

        if (typeof result === 'object') {
            return result.text || '';
        }

        return String(result);
    }

    /**
     * Input: Load the saved search.
     */
    function getInputData() {
        return search.load({
            id: SEARCH_ID
        });
    }

    /**
     * Map: Group search results by customer.
     */
    function map(context) {
        const result = JSON.parse(context.value);
        const customerId = getResultValue(result.values, 'GROUP(custitem24)') || 'UNASSIGNED';

        context.write({
            key: String(customerId),
            value: JSON.stringify(result.values)
        });
    }

    /**
     * Reduce: Create one Inventory Adjustment per customer.
     */
    function reduce(context) {
        const customerId = context.key === 'UNASSIGNED' ? null : Number(context.key);
        let customerName = getResultText(JSON.parse(context.values[0]), 'GROUP(custitem24)') || 'UNASSIGNED';
        let lineCount = 0;
        let skippedCount = 0;
        let failedCount = 0;
        const rowResults = [];

        log.audit({
            title: customerName + ' - REDUCE STARTED',
            details: {
                customerId: customerId,
                totalInputRows: context.values.length
            }
        });

        // --------------------------------------------------
        // 1. CREATE INVENTORY ADJUSTMENT HEADER
        // --------------------------------------------------

        let inventoryAdjustment;

        try {
            inventoryAdjustment = record.create({
                type: record.Type.INVENTORY_ADJUSTMENT,
                isDynamic: true
            });

            inventoryAdjustment.setValue({
                fieldId: 'customform',
                value: CUSTOM_FORM_ID
            });

            inventoryAdjustment.setValue({
                fieldId: 'subsidiary',
                value: SUBSIDIARY_ID
            });

            inventoryAdjustment.setValue({
                fieldId: 'account',
                value: ACCOUNT_ID
            });

            inventoryAdjustment.setValue({
                fieldId: 'trandate',
                value: new Date()
            });

            if (customerId) {
                inventoryAdjustment.setText({
                    fieldId: 'customer',
                    value: customerName
                });
            }
        } catch (e) {
            log.error({
                title: customerName + ' - HEADER CREATION FAILED',
                details: {
                    customerId: Number(customerId),
                    errorName: e.name,
                    errorMessage: e.message,
                    stack: e.stack
                }
            });

            throw e;
        }

        // --------------------------------------------------
        // 2. PROCESS EVERY INPUT ROW INDEPENDENTLY
        // --------------------------------------------------

        for (let index = 0; index < context.values.length; index++) {
            const rowNumber = index + 1;

            let row;
            let itemId = null;
            let qty = null;
            let locationId = null;
            let binNumber = null;
            let binName = null;
            let lotNumber = null;
            let binId = null;
            let lotId = null;

            let stage = 'PARSE_INPUT';
            let inventoryDetail = null;
            let rowCommitted = false;

            const rowResult = {
                rowNumber: rowNumber,
                customerId: Number(customerId),
                status: 'PROCESSING'
            };

            try {
                // Parse input
                row = JSON.parse(context.values[index]);

                // Extract saved search values
                stage = 'EXTRACT_SEARCH_VALUES';
                itemId = getResultValue(row, 'GROUP(internalid)');
                qty = Number(getResultValue(row, 'MAX(formulanumeric)'));
                locationId = getResultValue(row, 'GROUP(location.binOnHand)');
                binNumber = getResultValue(row, 'GROUP(binnumber.inventoryNumberBinOnHand)');
                binName = getResultText(row, 'GROUP(binname.inventoryNumberBinOnHand)');
                lotNumber = getResultValue(row, 'GROUP(inventorynumber.inventoryNumberBinOnHand)');
                customerName = getResultText(row, 'GROUP(custitem24)') || customerName;

                Object.assign(rowResult, {
                    itemId: itemId,
                    quantity: qty,
                    locationId: locationId,
                    binNumber: binNumber,
                    lotNumber: lotNumber
                });

                // Validate values
                stage = 'VALIDATE_INPUT';

                if (
                    !itemId ||
                    !locationId ||
                    !Number.isFinite(qty) ||
                    qty <= 0 ||
                    !binNumber ||
                    !lotNumber
                ) {
                    skippedCount++;

                    rowResult.status = 'SKIPPED';
                    rowResult.stage = stage;
                    rowResult.reason = 'Missing or invalid search result values';

                    log.error({
                        title: customerName + ' - ROW ' + rowNumber + ' SKIPPED',
                        details: rowResult
                    });

                    rowResults.push(rowResult);
                    continue;
                }

                // Resolve bin internal ID
                stage = 'LOOKUP_BIN';

                binId = Number(binNumber);

                rowResult.binId = binId;

                if (!binId) {
                    skippedCount++;

                    rowResult.status = 'SKIPPED';
                    rowResult.stage = stage;
                    rowResult.reason = 'Bin internal ID not found';

                    log.error({
                        title: customerName + ' - ROW ' + rowNumber + ' SKIPPED',
                        details: rowResult
                    });

                    rowResults.push(rowResult);
                    continue;
                }

                // Resolve inventory number internal ID
                stage = 'LOOKUP_INVENTORY_NUMBER';

                lotId = getInventoryNumberId(lotNumber, itemId);

                rowResult.lotId = lotId;

                if (!lotId) {
                    skippedCount++;

                    rowResult.status = 'SKIPPED';
                    rowResult.stage = stage;
                    rowResult.reason = 'Inventory number internal ID not found';

                    log.error({
                        title: customerName + ' - ROW ' + rowNumber + ' SKIPPED',
                        details: rowResult
                    });

                    rowResults.push(rowResult);
                    continue;
                }

                // Select new inventory line
                stage = 'SELECT_INVENTORY_LINE';

                inventoryAdjustment.selectNewLine({
                    sublistId: 'inventory'
                });

                // Set item
                stage = 'SET_ITEM';

                inventoryAdjustment.setCurrentSublistValue({
                    sublistId: 'inventory',
                    fieldId: 'item',
                    value: Number(itemId)
                });

                // Set location
                stage = 'SET_LOCATION';

                inventoryAdjustment.setCurrentSublistValue({
                    sublistId: 'inventory',
                    fieldId: 'location',
                    value: Number(locationId)
                });

                // Set adjustment quantity
                stage = 'SET_ADJUSTMENT_QUANTITY';

                inventoryAdjustment.setCurrentSublistValue({
                    sublistId: 'inventory',
                    fieldId: 'adjustqtyby',
                    value: qty * -1
                });

                // Get inventory detail subrecord
                stage = 'GET_INVENTORY_DETAIL';

                inventoryDetail =
                    inventoryAdjustment.getCurrentSublistSubrecord({
                        sublistId: 'inventory',
                        fieldId: 'inventorydetail'
                    });

                // Select inventory assignment line
                stage = 'SELECT_INVENTORY_ASSIGNMENT';

                inventoryDetail.selectNewLine({
                    sublistId: 'inventoryassignment'
                });

                // Set lot number
                stage = 'SET_ISSUE_INVENTORY_NUMBER';

                if (lotNumber == 'BOH') {
                    inventoryDetail.setCurrentSublistText({
                        sublistId: 'inventoryassignment',
                        fieldId: 'issueinventorynumber',
                        value: 'BOH'
                    });

                    inventoryDetail.setCurrentSublistValue({
                        sublistId: 'inventoryassignment',
                        fieldId: 'receiptinventorynumber',
                        value: 'BOH'
                    });

                    // Set bin
                    stage = 'SET_BIN_NUMBER';

                    inventoryDetail.setCurrentSublistValue({
                        sublistId: 'inventoryassignment',
                        fieldId: 'binnumber',
                        value: Number(binId)
                    });
                } else {
                    inventoryDetail.setCurrentSublistValue({
                        sublistId: 'inventoryassignment',
                        fieldId: 'issueinventorynumber',
                        value: Number(lotId)
                    });

                    inventoryDetail.setCurrentSublistValue({
                        sublistId: 'inventoryassignment',
                        fieldId: 'receiptinventorynumber',
                        value: Number(lotId)
                    });

                    // Set bin
                    stage = 'SET_BIN_NUMBER';

                    inventoryDetail.setCurrentSublistText({
                        sublistId: 'inventoryassignment',
                        fieldId: 'binnumber',
                        value: binName
                    });
                }

                // Set assignment quantity
                stage = 'SET_ASSIGNMENT_QUANTITY';

                inventoryDetail.setCurrentSublistValue({
                    sublistId: 'inventoryassignment',
                    fieldId: 'quantity',
                    value: qty * -1
                });

                // Commit inventory assignment
                stage = 'COMMIT_INVENTORY_ASSIGNMENT';

                inventoryDetail.commitLine({
                    sublistId: 'inventoryassignment'
                });

                // Commit inventory line
                stage = 'COMMIT_INVENTORY_LINE';

                inventoryAdjustment.commitLine({
                    sublistId: 'inventory'
                });

                rowCommitted = true;
                lineCount++;

                rowResult.status = 'SUCCESS';
                rowResult.stage = 'COMPLETED';
                rowResult.adjustmentQuantity = qty * -1;

                log.audit({
                    title: customerName + ' - ROW ' + rowNumber + ' SUCCESS',
                    details: rowResult
                });

            } catch (e) {
                failedCount++;

                rowResult.status = 'FAILED';
                rowResult.stage = stage;
                rowResult.errorName = e.name;
                rowResult.errorMessage = e.message;
                rowResult.stack = e.stack;

                // Attempt to cancel any unfinished inventory assignment.
                if (inventoryDetail) {
                    try {
                        inventoryDetail.cancelLine({
                            sublistId: 'inventoryassignment'
                        });
                    } catch (cancelAssignmentError) {
                        rowResult.cancelAssignmentError =
                            cancelAssignmentError.message;
                    }
                }

                // Attempt to cancel the unfinished inventory line.
                if (!rowCommitted) {
                    try {
                        inventoryAdjustment.cancelLine({
                            sublistId: 'inventory'
                        });
                    } catch (cancelLineError) {
                        rowResult.cancelLineError = cancelLineError.message;
                    }
                }

                log.error({
                    title: customerName + ' - ROW ' + rowNumber +
                        ' FAILED AT ' + stage,
                    details: rowResult
                });
            }

            rowResults.push(rowResult);
        }

        // --------------------------------------------------
        // 3. CUSTOMER PROCESSING SUMMARY
        // --------------------------------------------------

        const processingSummary = {
            customerId: customerId,
            customerName: customerName,
            totalInputRows: context.values.length,
            successfulLines: lineCount,
            skippedRows: skippedCount,
            failedRows: failedCount,
            rowResults: rowResults
        };

        log.audit({
            title: customerName + ' - ROW PROCESSING SUMMARY',
            details: processingSummary
        });

        // --------------------------------------------------
        // 4. DO NOT SAVE AN EMPTY INVENTORY ADJUSTMENT
        // --------------------------------------------------

        if (lineCount === 0) {
            log.error({
                title: customerName + ' - INVENTORY ADJUSTMENT NOT SAVED',
                details: {
                    reason: 'No inventory lines were successfully committed.',
                    totalInputRows: context.values.length,
                    successfulLines: lineCount,
                    skippedRows: skippedCount,
                    failedRows: failedCount
                }
            });

            return;
        }

        // --------------------------------------------------
        // 5. SAVE INVENTORY ADJUSTMENT
        // --------------------------------------------------

        try {
            if (customerName === 'UNASSIGNED') {
                inventoryAdjustment.setValue({
                    fieldId: 'memo',
                    value: 'Disposal of Rejected Items from Warehouse - Unassigned Customer'
                });
            } else {
                inventoryAdjustment.setValue({
                    fieldId: 'memo',
                    value: 'Disposal of Rejected Items from Warehouse - ' +
                        customerName
                });
            }

            const inventoryAdjustmentId = inventoryAdjustment.save({
                enableSourcing: true,
                ignoreMandatoryFields: false
            });

            log.audit({
                title: customerName + ' - INVENTORY ADJUSTMENT SAVED',
                details: {
                    customerId: customerId,
                    customerName: customerName,
                    inventoryAdjustmentId: inventoryAdjustmentId,
                    totalInputRows: context.values.length,
                    successfulLines: lineCount,
                    skippedRows: skippedCount,
                    failedRows: failedCount
                }
            });

        } catch (e) {
            log.error({
                title: customerName + ' - INVENTORY ADJUSTMENT SAVE FAILED',
                details: {
                    customerId: customerId,
                    customerName: customerName,
                    totalInputRows: context.values.length,
                    successfulLines: lineCount,
                    skippedRows: skippedCount,
                    failedRows: failedCount,
                    errorName: e.name,
                    errorMessage: e.message,
                    stack: e.stack
                }
            });

            throw e;
        }
    }

    /**
     * Retrieve Inventory Number internal ID.
     * Lot number is scoped to its item.
     */
    function getInventoryNumberId(lotNumber, itemId) {
        if (!lotNumber || !itemId) {
            return null;
        }

        const cacheKey = String(itemId) + '|' + String(lotNumber);

        if (CACHE.lots[cacheKey]) {
            return CACHE.lots[cacheKey];
        }

        const results = search.create({
            type: 'inventorynumber',
            filters: [
                ['inventorynumber', 'is', lotNumber],
                'AND',
                ['item', 'anyof', itemId]
            ],
            columns: [
                search.createColumn({
                    name: 'internalid'
                })
            ]
        }).run().getRange({
            start: 0,
            end: 1
        });

        if (results.length) {

            const id = results[0].getValue({
                name: 'internalid'
            });

            CACHE.lots[cacheKey] = id;

            return id;
        }

        log.error({
            title: 'Inventory Number Not Found',
            details: {
                lotNumber: lotNumber,
                itemId: itemId
            }
        });

        return null;
    }

    /**
     * Summarize: Log execution errors.
     */
    function summarize(summary) {
        if (summary.inputSummary.error) {
            log.error({
                title: 'Input Error',
                details: summary.inputSummary.error
            });
        }

        summary.mapSummary.errors.iterator().each(
            (key, error) => {
                log.error({
                    title: 'Map Error - ' + key,
                    details: error
                });

                return true;
            }
        );

        summary.reduceSummary.errors.iterator().each(
            (key, error) => {
                log.error({
                    title: 'Reduce Error - ' + key,
                    details: error
                });

                return true;
            }
        );

        log.audit({
            title: 'Disposal Clearing Summary',
            details: {
                usage: summary.usage,
                concurrency: summary.concurrency,
                yields: summary.yields
            }
        });
    }

    return {
        getInputData,
        map,
        reduce,
        summarize
    };

});