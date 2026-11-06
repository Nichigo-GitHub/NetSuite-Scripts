/**
 * @NApiVersion 2.1
 * @NScriptType ScheduledScript
 */
define(['N/search', 'N/record', 'N/log', 'N/runtime', 'N/task'],
    (search, record, log, runtime, task) => {

        const BATCH_SIZE = 300;

        function execute() {
            let processed = 0;
            let updated = 0;
            let skipped = 0;
            let failed = 0;

            var transactionSearch = search.load({
                id: 'customsearch5716'
            });

            const columns = transactionSearch.columns || [];

            log.error({
                title: 'SAVED SEARCH DIAGNOSTIC START',
                details: JSON.stringify({
                    searchId: 'customsearch5716',
                    searchType: transactionSearch.searchType,
                    columnCount: columns.length
                })
            });

            var pagedData = transactionSearch.runPaged({
                pageSize: 1000
            });

            for (let p = 0; p < pagedData.pageRanges.length; p++) {
                const page = pagedData.fetch({
                    index: p
                });

                for (let i = 0; i < page.data.length; i++) {
                    const result = page.data[i];
                    processed++;

                    const transactionType = result.getValue({
                        name: 'type',
                        summary: search.Summary.GROUP
                    });

                    const internalId = result.getValue({
                        name: 'internalid',
                        summary: search.Summary.GROUP
                    });

                    let fieldId;
                    let referenceValue = result.getValue({
                        name: 'formulatext',
                        summary: search.Summary.GROUP,
                        label: 'DR #'
                    });

                    const uppercaseValue = String(referenceValue)
                        .trim()
                        .toUpperCase();

                    if (transactionType === 'BinTrnfr') {
                        try {
                            const binTransfer = record.load({
                                type: 'bintransfer',
                                id: internalId,
                                isDynamic: false
                            });

                            if (String(referenceValue) === uppercaseValue) {
                                skipped++;
                            } else {
                                binTransfer.setValue({
                                    fieldId: 'custbody54',
                                    value: uppercaseValue
                                });

                                updated++;
                            }

                            binTransfer.setValue({
                                fieldId: 'custbody_case_check',
                                value: true
                            });

                            binTransfer.save({
                                enableSourcing: false,
                                ignoreMandatoryFields: true
                            });
                        } catch (e) {
                            failed++;

                            log.error({
                                title: 'Transaction Update Failed',
                                details: JSON.stringify({
                                    transactionType: transactionType,
                                    internalId: internalId,
                                    fieldId: 'custbody54',
                                    referenceValue: referenceValue,
                                    errorName: e.name || '',
                                    errorMessage: e.message || '',
                                    stack: e.stack || ''
                                })
                            });
                        }
                    } else if (transactionType === 'InvTrnfr') {
                        try {
                            const binTransfer = record.load({
                                type: record.Type.INVENTORY_TRANSFER,
                                id: internalId,
                                isDynamic: false
                            });

                            if (String(referenceValue) === uppercaseValue) {
                                skipped++;
                            } else {
                                binTransfer.setValue({
                                    fieldId: 'custbody54',
                                    value: uppercaseValue
                                });

                                updated++;
                            }

                            binTransfer.setValue({
                                fieldId: 'custbody_case_check',
                                value: true
                            });

                            binTransfer.save({
                                enableSourcing: false,
                                ignoreMandatoryFields: true
                            });
                        } catch (e) {
                            failed++;

                            log.error({
                                title: 'Transaction Update Failed',
                                details: JSON.stringify({
                                    transactionType: transactionType,
                                    internalId: internalId,
                                    fieldId: fieldId,
                                    referenceValue: referenceValue,
                                    errorName: e.name || '',
                                    errorMessage: e.message || '',
                                    stack: e.stack || ''
                                })
                            });
                        }
                    } else {
                        skipped++;
                        continue;
                    }

                    if (processed >= BATCH_SIZE) {
                        const currentScript = runtime.getCurrentScript();

                        const nextTask = task.create({
                            taskType: task.TaskType.SCHEDULED_SCRIPT,
                            scriptId: currentScript.id,
                            deploymentId: currentScript.deploymentId
                        });

                        log.error({
                            title: 'Reference Uppercase Update Completed',
                            details: {
                                processed: processed,
                                updated: updated,
                                skipped: skipped,
                                failed: failed
                            }
                        });

                        nextTask.submit();
                        return;
                    }
                }
            }
        }

        return {
            execute: execute
        };
    });