/**
 * @NApiVersion 2.1
 * @NScriptType ScheduledScript
 */
define([
    'N/search',
    'N/record',
    'N/runtime',
    'N/task',
    'N/log',
    'N/format'
], function (search, record, runtime, task, log, format) {

    var PARAM_LAST_ID = 'custscript_fgcode_last_id';
    var GOVERNANCE_THRESHOLD = 300;

    function execute(context) {
        var script = runtime.getCurrentScript();
        var currentYear = new Date().getFullYear();

        var lastProcessedId = Number(
            script.getParameter({
                name: PARAM_LAST_ID
            }) || 0
        );

        var startDate = format.format({
            value: new Date(currentYear, 0, 1),
            type: format.Type.DATE
        });

        var endDate = format.format({
            value: new Date(currentYear, 11, 31),
            type: format.Type.DATE
        });

        var filters = [
            ['type', search.Operator.ANYOF, 'WorkOrd'],
            'AND',
            ['subsidiary', search.Operator.ANYOF, '14'],
            'AND',
            ['mainline', search.Operator.IS, 'T'],
            'AND',
            ['trandate', search.Operator.WITHIN, startDate, endDate],
            'AND',
            ['custbody_fgcode', search.Operator.ANYOF, '@NONE@'],
            'AND',
            ['internalidnumber', search.Operator.GREATERTHAN,
                lastProcessedId]
        ];

        var workOrderSearch = search.create({
            type: search.Type.TRANSACTION,
            filters: filters,
            columns: [
                search.createColumn({
                    name: 'internalid',
                    sort: search.Sort.ASC
                })
            ]
        });

        var pagedData = workOrderSearch.runPaged({
            pageSize: 1000
        });

        var updated = 0;
        var skipped = 0;
        var failed = 0;

        log.audit({
            title: 'FG Code Update Started',
            details: {
                totalResults: pagedData.count,
                subsidiary: 14,
                year: currentYear,
                resumeAfterId: lastProcessedId
            }
        });

        for (var p = 0; p < pagedData.pageRanges.length; p++) {
            var page = pagedData.fetch({
                index: p
            });

            for (var r = 0; r < page.data.length; r++) {

                // Resume from the last processed ID if governance is low.
                if (script.getRemainingUsage() < GOVERNANCE_THRESHOLD) {
                    reschedule(lastProcessedId);
                    return;
                }

                var workOrderId = page.data[r].getValue({
                    name: 'internalid'
                });

                if (!workOrderId) {
                    failed++;

                    log.error({
                        title: 'Missing Work Order Internal ID',
                        details: {
                            pageIndex: p,
                            rowIndex: r
                        }
                    });

                    continue;
                }

                try {
                    var workOrder = record.load({
                        type: record.Type.WORK_ORDER,
                        id: workOrderId,
                        isDynamic: false
                    });

                    var assemblyItemId = workOrder.getValue({
                        fieldId: 'assemblyitem'
                    });

                    var existingFgCode = workOrder.getValue({
                        fieldId: 'custbody_fgcode'
                    });

                    // Recheck the field before updating.
                    if (existingFgCode) {
                        skipped++;
                        continue;
                    }

                    if (!assemblyItemId) {
                        skipped++;

                        log.debug({
                            title: 'Missing Assembly Item',
                            details: {
                                workOrderId: workOrderId
                            }
                        });

                        continue;
                    }

                    // Check the actual assembly item's inactive status.
                    var itemInfo = search.lookupFields({
                        type: 'assemblyitem',
                        id: assemblyItemId,
                        columns: ['isinactive']
                    });

                    if (itemInfo.isinactive === true ||
                        itemInfo.isinactive === 'T') {

                        skipped++;

                        log.debug({
                            title: 'Inactive Assembly Item - Skipped',
                            details: {
                                workOrderId: workOrderId,
                                assemblyItemId: assemblyItemId
                            }
                        });

                        continue;
                    }

                    workOrder.setValue({
                        fieldId: 'custbody_fgcode',
                        value: assemblyItemId
                    });

                    workOrder.save({
                        enableSourcing: false,
                        ignoreMandatoryFields: true
                    });

                    updated++;

                    log.audit({
                        title: 'Work Order Updated',
                        details: {
                            workOrderId: workOrderId,
                            assemblyItemId: assemblyItemId
                        }
                    });

                } catch (e) {
                    failed++;

                    log.error({
                        title: 'Work Order Update Failed: ' + workOrderId,
                        details: {
                            name: e.name,
                            message: e.message
                        }
                    });

                } finally {
                    // Advance even after a failed record so one bad record
                    // cannot cause an endless rescheduling loop.
                    lastProcessedId = Number(workOrderId);
                }
            }
        }

        log.audit({
            title: 'FG Code Update Finished',
            details: {
                totalResults: pagedData.count,
                updated: updated,
                skipped: skipped,
                failed: failed,
                lastProcessedId: lastProcessedId
            }
        });
    }

    function reschedule(lastProcessedId) {
        var script = runtime.getCurrentScript();

        try {
            var scheduledTask = task.create({
                taskType: task.TaskType.SCHEDULED_SCRIPT,
                scriptId: script.id,
                deploymentId: script.deploymentId,
                params: {
                    custscript_fgcode_last_id: String(lastProcessedId)
                }
            });

            var taskId = scheduledTask.submit();

            log.audit({
                title: 'FG Code Script Rescheduled',
                details: {
                    taskId: taskId,
                    resumeAfterId: lastProcessedId
                }
            });

        } catch (e) {
            log.error({
                title: 'FG Code Reschedule Failed',
                details: {
                    resumeAfterId: lastProcessedId,
                    name: e.name,
                    message: e.message
                }
            });

            throw e;
        }
    }

    return {
        execute: execute
    };
});