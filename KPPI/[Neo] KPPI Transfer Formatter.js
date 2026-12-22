
/**
 * @NApiVersion 2.1
 * @NScriptType MapReduceScript
 */
define(['N/search', 'N/record', 'N/log'], (search, record, log) => {
    const SAVED_SEARCH_ID = 'customsearch5716';
    const SOURCE_FIELD = 'custbody23';
    const TARGET_FIELD = 'custbody563';

    /**
     * Remove whitespace and normalize the Inventory Transfer number.
     *
     * Example:
     * JOM0066698 - RM T1 -> JOM0066698-RM-T1
     * JOM0066698RMT1     -> JOM0066698-RM-T1
     * JOM0066698RM       -> JOM0066698-RM
     */
    function normalizeTranId(value) {
        if (!value) {
            return '';
        }

        let tranid = String(value).replace(/\s+/g, '');

        // Replace RMT with RM-T
        tranid = tranid.replace(/RMT/g, 'RM-T');

        // Add a hyphen before RM if one is missing
        tranid = tranid.replace(/(^|[^-])RM/g, '$1-RM');

        return tranid;
    }

    /**
     * Search for the Work Order using its transaction number.
     */
    function findWorkOrder(workOrderNumber) {
        if (!workOrderNumber)
            return null;

        const workOrderSearch = search.create({
            type: search.Type.TRANSACTION,
            filters: [
                ['type', search.Operator.ANYOF, 'WorkOrd'],
                'AND',
                ['tranid', search.Operator.IS, workOrderNumber]
            ],
            columns: [
                search.createColumn({
                    name: 'internalid'
                })
            ]
        });

        const results = workOrderSearch.run().getRange({
            start: 0,
            end: 1
        });

        if (results && results.length > 0) {
            return results[0].getValue({
                name: 'internalid'
            });
        }

        return null;
    }

    /**
     * INPUT
     * Load the saved search and add the empty custbody563 filter.
     */
    function getInputData() {
        const inventoryTransferSearch = search.load({
            id: SAVED_SEARCH_ID
        });

        inventoryTransferSearch.filters.push(
            search.createFilter({
                name: TARGET_FIELD,
                operator: search.Operator.ISEMPTY
            })
        );

        return inventoryTransferSearch;
    }

    /**
     * MAP
     * Extract Inventory Transfer Internal IDs.
     *
     * The same transaction may appear more than once in the
     * saved search due to grouping. Reduce will deduplicate IDs.
     */
    function map(context) {
        const result = JSON.parse(context.value);

        const internalId = result.values['GROUP(internalid)']?.value;

        if (!internalId) {
            log.error({
                title: 'Missing Inventory Transfer Internal ID',
                details: context.value
            });
            return;
        }

        context.write({
            key: String(internalId),
            value: String(internalId)
        });
    }

    /**
     * REDUCE
     * Process each unique Inventory Transfer.
     */
    function reduce(context) {

        const inventoryTransferId = context.key;

        try {
            const inventoryTransfer = record.load({
                type: record.Type.INVENTORY_TRANSFER,
                id: inventoryTransferId,
                isDynamic: false
            });

            // Recheck because the record might have been updated
            // after the saved search retrieved it.
            const existingWorkOrder = inventoryTransfer.getValue({
                fieldId: TARGET_FIELD
            });

            if (existingWorkOrder) {
                log.audit({
                    title: 'Skipped - Work Order Already Linked',
                    details: inventoryTransferId
                });
                return;
            }

            let recordChanged = false;

            // ----------------------------------------
            // 1. Normalize Inventory Transfer tranid
            // ----------------------------------------

            const currentTranId = inventoryTransfer.getValue({
                fieldId: 'tranid'
            });

            const normalizedTranId = normalizeTranId(currentTranId);

            if (normalizedTranId && normalizedTranId !== currentTranId) {

                inventoryTransfer.setValue({
                    fieldId: 'tranid',
                    value: normalizedTranId
                });

                recordChanged = true;
            }

            // ----------------------------------------
            // 2. Retrieve and normalize custbody23
            // ----------------------------------------

            const rawWorkOrderNumber = inventoryTransfer.getValue({
                fieldId: SOURCE_FIELD
            });

            const normalizedWorkOrderNumber = normalizeTranId(
                rawWorkOrderNumber
            );

            if (!normalizedWorkOrderNumber) {

                log.audit({
                    title: 'Skipped - Empty Job Order Number',
                    details: {
                        inventoryTransferId: inventoryTransferId,
                        tranid: normalizedTranId
                    }
                });

                // Still save the normalized tranid, if changed.
                if (recordChanged) {
                    inventoryTransfer.save({
                        enableSourcing: true
                    });
                }

                return;
            }

            // ----------------------------------------
            // 3. Find matching Work Order
            // ----------------------------------------

            const workOrderId = findWorkOrder(
                normalizedWorkOrderNumber
            );

            if (workOrderId) {

                // ----------------------------------------
                // 4. Set Work Order Internal ID
                // ----------------------------------------

                inventoryTransfer.setValue({
                    fieldId: TARGET_FIELD,
                    value: Number(workOrderId)
                });

                recordChanged = true;

                log.audit({
                    title: 'Work Order Matched',
                    details: {
                        inventoryTransferId: inventoryTransferId,
                        tranid: normalizedTranId,
                        workOrderNumber: normalizedWorkOrderNumber,
                        workOrderInternalId: workOrderId
                    }
                });

            } else {

                log.audit({
                    title: 'Work Order Not Found',
                    details: {
                        inventoryTransferId: inventoryTransferId,
                        tranid: normalizedTranId,
                        workOrderNumber: normalizedWorkOrderNumber
                    }
                });
            }

            // ----------------------------------------
            // 5. Save Inventory Transfer
            // ----------------------------------------

            if (recordChanged) {

                const savedId = inventoryTransfer.save({
                    enableSourcing: true
                });

                log.audit({
                    title: 'Inventory Transfer Updated',
                    details: {
                        inventoryTransferId: savedId,
                        tranid: normalizedTranId,
                        workOrderId: workOrderId || 'No match'
                    }
                });
            }

        } catch (e) {

            log.error({
                title: 'Inventory Transfer Processing Error: ' + inventoryTransferId,
                details: {
                    name: e.name,
                    message: e.message,
                    stack: e.stack
                }
            });
        }
    }

    /**
     * SUMMARIZE
     * Report script execution and errors.
     */
    function summarize(summary) {

        log.audit({
            title: 'Map/Reduce Execution Completed',
            details: {
                usage: summary.usage,
                concurrency: summary.concurrency,
                yields: summary.yields
            }
        });

        summary.mapSummary.errors.iterator().each(
            (key, error) => {
                log.error({
                    title: 'Map Error: ' + key,
                    details: error
                });
                return true;
            }
        );

        summary.reduceSummary.errors.iterator().each(
            (key, error) => {
                log.error({
                    title: 'Reduce Error: ' + key,
                    details: error
                });
                return true;
            }
        );

        if (summary.inputSummary.error) {
            log.error({
                title: 'Input Error',
                details: summary.inputSummary.error
            });
        }
    }

    return {
        getInputData: getInputData,
        map: map,
        reduce: reduce,
        summarize: summarize
    };

});