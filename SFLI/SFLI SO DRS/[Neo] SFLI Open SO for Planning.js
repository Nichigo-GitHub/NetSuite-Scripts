/**
 * @NApiVersion 2.x
 * @NScriptType ClientScript
 */
define(['N/search', 'N/log', 'N/ui/dialog', 'N/record', 'N/runtime'], function (search, log, dialog, record, runtime) {
    var previousCustomer = null;
    var isFieldChangeScriptActive = true;
    var lineInitVal = false;
    var revert = false;
    var searchFulfillment = true;
    var contextMode = '';
    var forecastDRSSnapshot = {};
    var memberItemsCache = {};
    var itemActiveCache = {};
    var DEBUG_LOGS = false;
    var userObj = runtime.getCurrentUser();
    if (!DEBUG_LOGS) {
        log.debug = function () { };
    }
    const sublistId = 'recmachcustrecord783';
    const fieldIdsToCheck = [
        'custrecord788', 'custrecord789', 'custrecord790', 'custrecord791',
        'custrecord792', 'custrecord793', 'custrecord794', 'custrecord795',
        'custrecord796', 'custrecord797', 'custrecord798', 'custrecord799',
        'custrecord800', 'custrecord801', 'custrecord802', 'custrecord803',
        'custrecord804', 'custrecord805', 'custrecord806', 'custrecord807',
        'custrecord808', 'custrecord809', 'custrecord810', 'custrecord811',
        'custrecord812', 'custrecord813', 'custrecord814', 'custrecord815',
        'custrecord816', 'custrecord817', 'custrecord818'
    ];
    const forecastDRS = [
        'custrecord946', 'custrecord947', 'custrecord948', 'custrecord949',
        'custrecord950', 'custrecord951', 'custrecord952', 'custrecord953',
        'custrecord954', 'custrecord955'
    ];
    const currentDate = new Date();
    const currentDay = currentDate.getDate();
    var currentMonthValue = currentDate.getMonth() + 1;
    const monthNames = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];

    function collectSearchResults(searchObj, pageSize) {
        var collectedResults = [];
        var searchRunner = searchObj.run();
        var start = 0;
        var batch;

        do {
            batch = searchRunner.getRange({
                start: start,
                end: start + pageSize
            }) || [];

            if (batch.length) {
                collectedResults = collectedResults.concat(batch);
            }

            start += pageSize;
        } while (batch.length === pageSize);

        return collectedResults;
    }

    function setSublistValuesOnAllLines(currentRecord, valuesByFieldId) {
        var lineCount = currentRecord.getLineCount({
            sublistId: sublistId
        });

        for (var i = 0; i < lineCount; i++) {
            currentRecord.selectLine({
                sublistId: sublistId,
                line: i
            });

            for (var fieldId in valuesByFieldId) {
                if (valuesByFieldId.hasOwnProperty(fieldId)) {
                    currentRecord.setCurrentSublistValue({
                        sublistId: sublistId,
                        fieldId: fieldId,
                        value: valuesByFieldId[fieldId]
                    });
                }
            }

            currentRecord.commitLine({
                sublistId: sublistId
            });
        }
    }

    function isSearchResultItemActive(result) {
        var inactiveValue = result.getValue({
            name: 'isinactive',
            join: 'item',
            summary: search.Summary.GROUP
        });

        return inactiveValue !== true && inactiveValue !== 'T';
    }

    // Page Init Function - Loads when the form is loaded
    function pageInit(context) {
        var currentRecord = context.currentRecord;

        var userId = userObj.id;
        var roleId = userObj.role;

        if (roleId == 1204 || userId == 10006) {
            currentRecord.setValue({
                fieldId: 'custrecord_ipd',
                value: true
            });
        }

        var DRSname = currentRecord.getField({
            fieldId: 'custrecorddrs_name'
        });
        var customer = currentRecord.getText({
            fieldId: 'custrecord782'
        });
        var date = currentRecord.getField({
            fieldId: 'custrecord781'
        });
        var monthField = currentRecord.getField({
            fieldId: 'custrecord837'
        });
        var month = currentRecord.getValue({
            fieldId: 'custrecord837'
        });
        var advanceDRS = currentRecord.getValue({
            fieldId: 'custrecord838'
        });

        DRSname.isDisabled = true;
        date.isDisabled = true;

        contextMode = context.mode;

        if (contextMode === 'edit') {
            log.debug('Context Mode', 'Edit');
            if (advanceDRS == 1) {
                monthField.isDisabled = false;
                log.debug({
                    title: 'Advance DRS == 1',
                    details: 'Month field enabled'
                })
            }

            /* if (month == currentMonthValue) {
                currentRecord.setValue({
                    fieldId: 'custrecord838',
                    value: 2
                });

                advanceDRS = currentRecord.getValue({
                    fieldId: 'custrecord838'
                });

                log.debug({
                    title: 'month == currentMonthValue',
                    details: 'Advance DRS set to 2'
                })
            } */

            if (customer /*  && advanceDRS == 2 */) {
                if (advanceDRS == 1) {
                    searchFulfillment = false;
                    log.debug({
                        title: 'Advance DRS == 1',
                        details: 'Search Fulfillment disabled'
                    })
                }

                isFieldChangeScriptActive = false;
                loadSublistData(currentRecord, customer, contextMode);
            }
        } else {
            log.debug('Context Mode', 'Not Edit');
            currentRecord.setValue({
                fieldId: 'custrecord837',
                value: currentMonthValue
            });

            currentRecord.setValue({
                fieldId: 'custrecord838',
                value: 2
            });

            monthField.isDisabled = true;
        }
    }

    // Function to react when a field changes value
    function fieldChanged(context) {
        if (!isFieldChangeScriptActive) return;

        var currentRecord = context.currentRecord;

        if (context.fieldId === 'custrecord782') {
            var customer = currentRecord.getText({
                fieldId: 'custrecord782'
            });

            if (!customer == '') {
                var currentMonth = currentRecord.getValue({
                    fieldId: 'custrecord837'
                });
                var currentMonthTextValue = monthNames[parseInt(currentMonth, 10) - 1];

                var advanceStatus = currentRecord.getValue({
                    fieldId: 'custrecord838'
                });

                var IPDDRS = currentRecord.getValue({
                    fieldId: 'custrecord_ipd'
                });

                var year = currentDate.getFullYear();

                if (advanceStatus == 1 && currentMonthValue == 12) {
                    year = currentDate.getFullYear() + 1;
                }

                if (IPDDRS) {
                    var drsName = customer + ' IPD DRS [ ' + currentMonthTextValue + ' ' + year + ' ]';
                } else {
                    var drsName = customer + ' DRS [ ' + currentMonthTextValue + ' ' + year + ' ]';
                }

                log.debug({
                    title: 'DRS Name',
                    details: drsName
                });

                // Search for other records with the same DRS name
                var drsSearch = search.create({
                    type: 'customrecord1874',
                    filters: [
                        ['custrecorddrs_name', 'is', drsName]
                    ],
                    columns: ['custrecorddrs_name']
                });

                var hasMatch = drsSearch.run().getRange({
                    start: 0,
                    end: 1
                }).length > 0;

                if (hasMatch) {
                    dialog.alert({
                        title: 'Duplicate DRS Name',
                        message: 'SO DRS with the name "' + drsName + '" already exists. Please choose a different customer or month.'
                    });
                    currentRecord.setValue({
                        fieldId: 'custrecord782',
                        value: ''
                    });
                    log.debug('Duplicate DRS Name found', drsName);
                    return;
                } else {
                    currentRecord.setValue({
                        fieldId: 'custrecorddrs_name',
                        value: drsName
                    });
                }

                if (customer !== previousCustomer && customer != '') {
                    previousCustomer = customer;
                    clearSublist(currentRecord);
                    loadSublistData(currentRecord, customer, contextMode);
                } else if (!customer || customer == '' || customer == null) {
                    clearSublist(currentRecord);
                }
            }
        }

        if (context.fieldId === 'custrecord837') {
            var advanceDRSmonth = currentRecord.getText({
                fieldId: 'custrecord837'
            });

            var advanceDRSmonthValue = currentRecord.getValue({
                fieldId: 'custrecord837'
            });

            var IPDDRS = currentRecord.getValue({
                fieldId: 'custrecord_ipd'
            });

            var customer = currentRecord.getText({
                fieldId: 'custrecord782'
            });

            var advanceStatus = currentRecord.getValue({
                fieldId: 'custrecord838'
            });

            var year = currentDate.getFullYear();

            if (advanceStatus == 1 && currentMonthValue == 12) {
                year = currentDate.getFullYear() + 1;
                setSublistValuesOnAllLines(currentRecord, {
                    custrecord856: currentDate.getFullYear() + 1
                });
            }

            if (IPDDRS) {
                currentRecord.setValue({
                    fieldId: 'custrecorddrs_name',
                    value: customer + ' IPDDRS [ ' + advanceDRSmonth + ' ' + year + ' ]'
                });
            } else {
                currentRecord.setValue({
                    fieldId: 'custrecorddrs_name',
                    value: customer + ' DRS [ ' + advanceDRSmonth + ' ' + year + ' ]'
                });
            }

            setSublistValuesOnAllLines(currentRecord, {
                custrecord846: advanceDRSmonthValue
            });
        }

        if (context.fieldId === 'custrecord838') {
            var advanceDRSValue = currentRecord.getValue({
                fieldId: 'custrecord838'
            });

            if (advanceDRSValue == 1) {
                log.debug('Advance DRS = 1', 'Processing for Advance DRS');
                var monthField = currentRecord.getField({
                    fieldId: 'custrecord837'
                });
                var month = currentRecord.getValue({
                    fieldId: 'custrecord837'
                });

                monthField.isDisabled = false;

                if (month > 0 && month < 11) {
                    currentRecord.setValue({
                        fieldId: 'custrecord837',
                        value: parseInt(month) + 1
                    });
                } else if (month == 12) {
                    currentRecord.setValue({
                        fieldId: 'custrecord837',
                        value: 1
                    });
                }

                if (contextMode === 'create') {
                    searchFulfillment = false;
                    log.debug('Search Fulfillment Disabled', 'Context Mode is Create');
                }

                const wasActive = isFieldChangeScriptActive;
                isFieldChangeScriptActive = false;

                try {
                    setSublistValuesOnAllLines(currentRecord, {
                        custrecord835: 0,
                        custrecord845: 0,
                        custrecord846: parseInt(month, 10) + 1
                    });
                } finally {
                    isFieldChangeScriptActive = wasActive;
                    revert = true;
                }
            } else if (advanceDRSValue == 2) {
                setSublistValuesOnAllLines(currentRecord, {
                    custrecord846: currentMonthValue
                });

                if (contextMode === 'create' && revert) {
                    searchFulfillment = true;
                    customer = currentRecord.getValue({
                        fieldId: 'custrecord782'
                    });
                    loadItemFulfillment(currentRecord, customer, contextMode);
                    revert = false;
                }

                var month = currentRecord.getValue({
                    fieldId: 'custrecord837'
                });

                currentRecord.setValue({
                    fieldId: 'custrecord837',
                    value: currentMonthValue
                });

                var monthField = currentRecord.getField({
                    fieldId: 'custrecord837'
                });

                monthField.isDisabled = true;
            }
        }

        var fieldIndex = fieldIdsToCheck.indexOf(context.fieldId);
        if (fieldIndex !== -1 && lineInitVal) {
            log.debug({
                title: 'fieldChanged - fieldIdsToCheck match',
                details: 'fieldId: ' + context.fieldId + ', fieldIndex: ' + fieldIndex
            });
            isFieldChangeScriptActive = false;
            // Update Total DRS
            var sumTotal = 0;
            var breakdown = '';
            for (var k = 0; k < fieldIdsToCheck.length; k++) {
                var fieldId = fieldIdsToCheck[k];
                var value = currentRecord.getCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: fieldId/* ,
                    line: context.line */
                });
                var numValue = Number(value) || 0;
                sumTotal += numValue;
                breakdown += value + ', ';
            }
            log.debug({
                title: 'Total DRS Calculation',
                details: 'Line: ' + context.line + ', Breakdown: ' + breakdown + 'Total: ' + sumTotal
            });
            // Determine which forecastDRS index to use
            var forecastIndex;
            if (fieldIndex >= 27 && fieldIndex <= 30) {
                forecastIndex = 9;
            } else {
                forecastIndex = Math.floor(fieldIndex / 3);
            }

            // Only process if forecastIndex is within forecastDRS range
            if (forecastIndex >= 0 && forecastIndex < forecastDRS.length) {
                var forecastFieldId = forecastDRS[forecastIndex];

                // Always use sublistId, only process if context.line is a number
                if (typeof context.line === 'number') {
                    currentRecord.selectLine({
                        sublistId: sublistId,
                        line: context.line
                    });

                    var sum = 0;

                    if (context.fieldId == 'custrecord788' || context.fieldId == 'custrecord789' || context.fieldId == 'custrecord790') {
                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord788'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord789'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord790'
                        })) || 0;
                    } else if (context.fieldId == 'custrecord791' || context.fieldId == 'custrecord792' || context.fieldId == 'custrecord793') {
                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord791'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord792'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord793'
                        })) || 0;
                    } else if (context.fieldId == 'custrecord794' || context.fieldId == 'custrecord795' || context.fieldId == 'custrecord796') {
                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord794'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord795'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord796'
                        })) || 0;
                    } else if (context.fieldId == 'custrecord797' || context.fieldId == 'custrecord798' || context.fieldId == 'custrecord799') {
                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord797'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord798'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord799'
                        })) || 0;
                    } else if (context.fieldId == 'custrecord800' || context.fieldId == 'custrecord801' || context.fieldId == 'custrecord802') {
                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord800'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord801'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord802'
                        })) || 0;
                    } else if (context.fieldId == 'custrecord803' || context.fieldId == 'custrecord804' || context.fieldId == 'custrecord805') {
                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord803'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord804'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord805'
                        })) || 0;
                    } else if (context.fieldId == 'custrecord806' || context.fieldId == 'custrecord807' || context.fieldId == 'custrecord808') {
                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord806'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord807'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord808'
                        })) || 0;
                    } else if (context.fieldId == 'custrecord809' || context.fieldId == 'custrecord810' || context.fieldId == 'custrecord811') {
                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord809'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord810'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord811'
                        })) || 0;
                    } else if (context.fieldId == 'custrecord812' || context.fieldId == 'custrecord813' || context.fieldId == 'custrecord814') {
                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord812'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord813'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord814'
                        })) || 0;
                    } else if (context.fieldId == 'custrecord815' || context.fieldId == 'custrecord816' || context.fieldId == 'custrecord817' || context.fieldId == 'custrecord818') {
                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord815'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord816'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord817'
                        })) || 0;

                        sum += Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord818'
                        })) || 0;
                    }

                    // Get the changed value from the sublist line
                    var changedValue = Number(currentRecord.getCurrentSublistValue({
                        sublistId: sublistId,
                        fieldId: context.fieldId
                    })) || 0;

                    forecastDRSSnapshot[context.line][context.fieldId] = changedValue;

                    // Get current forecast value from the sublist line
                    var forecastValue = Number(currentRecord.getCurrentSublistValue({
                        sublistId: sublistId,
                        fieldId: forecastFieldId
                    })) || 0;

                    var newForecastValue = 0;
                    var remainder = 0;

                    // Deduct changed value from forecast
                    if (forecastDRSSnapshot[context.line] && forecastDRSSnapshot[context.line][forecastFieldId] !== undefined) {
                        var snapshot = forecastDRSSnapshot[context.line][forecastFieldId];

                        if (sum > snapshot) {
                            newForecastValue = 0;

                            remainder = sum - snapshot;
                        } else if (sum > snapshot) {
                            newForecastValue = 0;
                        } else if (sum < snapshot && sum >= 0) {
                            newForecastValue = snapshot - sum;
                        } else {
                            newForecastValue = snapshot - sum;
                        }
                    }

                    log.debug({
                        title: 'Forecast Update (sublist)',
                        details: 'fieldId: ' + context.fieldId +
                            ', changedValue: ' + changedValue +
                            ', sum: ' + sum +
                            ', sumTotal: ' + sumTotal +
                            ', forecastFieldId: ' + forecastFieldId +
                            ', forecastValue: ' + forecastValue +
                            ', newForecastValue: ' + newForecastValue
                    });

                    // Update forecast field in sublist line
                    currentRecord.setCurrentSublistValue({
                        sublistId: sublistId,
                        fieldId: forecastFieldId,
                        value: newForecastValue
                    });
                    currentRecord.setCurrentSublistValue({
                        sublistId: sublistId,
                        fieldId: 'custrecord996',
                        value: sumTotal
                    });

                    log.debug({
                        title: 'ForecastDRS Changed',
                        details: 'Set ' + forecastFieldId + ' on line ' + context.line + ' to value: ' + newForecastValue + ' (fieldChanged)'
                    });

                    if (remainder > 0) {
                        var nextIndex = forecastIndex;
                        var totalForecastValue = currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord995'
                        });
                        var maybeNegative = 0;
                        while (remainder > 0) {
                            nextIndex += 1;
                            if (nextIndex < forecastDRS.length) {
                                var nextForecastFieldId = forecastDRS[nextIndex];
                                var nextForecastValue = Number(currentRecord.getCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: nextForecastFieldId
                                })) || 0;

                                if (nextForecastValue >= remainder) {
                                    newForecastValue = nextForecastValue - remainder;
                                    totalForecastValue -= remainder;
                                    remainder = 0;
                                } else {
                                    newForecastValue = 0;
                                    remainder -= nextForecastValue;
                                    totalForecastValue -= remainder;
                                }

                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: nextForecastFieldId,
                                    value: newForecastValue
                                });

                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord995',
                                    value: totalForecastValue
                                });

                                log.debug({
                                    title: 'ForecastDRS Changed',
                                    details: 'Set ' + nextForecastFieldId + ' on line ' + context.line + ' to value: ' + newForecastValue + ' (fieldChanged, remainder loop)'
                                });

                            } else {
                                log.debug('No more forecast fields to update');
                                break;
                            }
                        }
                    } else {
                        var total = forecastDRSSnapshot[context.line]['custrecord995'] || 0;
                        var sum1 = 0;
                        for (var i = 0; i < 3; i++) {
                            sum1 += Number(currentRecord.getCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: fieldIdsToCheck[i]
                            })) || 0;
                        }

                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: forecastDRS[0],
                            value: Math.max(forecastDRSSnapshot[context.line][forecastDRS[0]] - sum1, 0)
                        });

                        log.debug({
                            title: 'ForecastDRS Changed',
                            details: 'Set ' + forecastDRS[0] + ' on line ' + context.line + ' to value: ' + Math.max(forecastDRSSnapshot[context.line][forecastDRS[0]] - sum1, 0) + ' (fieldChanged, else block)'
                        });

                        var sum2 = 0;
                        for (var i = 3; i < 6; i++) {
                            sum2 += Number(currentRecord.getCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: fieldIdsToCheck[i]
                            })) || 0;
                        }

                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: forecastDRS[1],
                            value: Math.max(forecastDRSSnapshot[context.line][forecastDRS[1]] - sum2, 0)
                        });

                        log.debug({
                            title: 'ForecastDRS Changed',
                            details: 'Set ' + forecastDRS[1] + ' on line ' + context.line + ' to value: ' + Math.max(forecastDRSSnapshot[context.line][forecastDRS[1]] - sum2, 0) + ' (fieldChanged, else block)'
                        });

                        var sum3 = 0;
                        for (var i = 6; i < 9; i++) {
                            sum3 += Number(currentRecord.getCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: fieldIdsToCheck[i]
                            })) || 0;
                        }

                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: forecastDRS[2],
                            value: Math.max(forecastDRSSnapshot[context.line][forecastDRS[2]] - sum3, 0)
                        });

                        log.debug({
                            title: 'ForecastDRS Changed',
                            details: 'Set ' + forecastDRS[2] + ' on line ' + context.line + ' to value: ' + Math.max(forecastDRSSnapshot[context.line][forecastDRS[2]] - sum3, 0) + ' (fieldChanged, else block)'
                        });

                        var sum4 = 0;
                        for (var i = 9; i < 12; i++) {
                            sum4 += Number(currentRecord.getCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: fieldIdsToCheck[i]
                            })) || 0;
                        }

                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: forecastDRS[3],
                            value: Math.max(forecastDRSSnapshot[context.line][forecastDRS[3]] - sum4, 0)
                        });

                        log.debug({
                            title: 'ForecastDRS Changed',
                            details: 'Set ' + forecastDRS[3] + ' on line ' + context.line + ' to value: ' + Math.max(forecastDRSSnapshot[context.line][forecastDRS[3]] - sum4, 0) + ' (fieldChanged, else block)'
                        });

                        var sum5 = 0;
                        for (var i = 12; i < 15; i++) {
                            sum5 += Number(currentRecord.getCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: fieldIdsToCheck[i]
                            })) || 0;
                        }

                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: forecastDRS[4],
                            value: Math.max(forecastDRSSnapshot[context.line][forecastDRS[4]] - sum5, 0)
                        });

                        log.debug({
                            title: 'ForecastDRS Changed',
                            details: 'Set ' + forecastDRS[4] + ' on line ' + context.line + ' to value: ' + Math.max(forecastDRSSnapshot[context.line][forecastDRS[4]] - sum5, 0) + ' (fieldChanged, else block)'
                        });

                        var sum6 = 0;
                        for (var i = 15; i < 18; i++) {
                            sum6 += Number(currentRecord.getCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: fieldIdsToCheck[i]
                            })) || 0;
                        }

                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: forecastDRS[5],
                            value: Math.max(forecastDRSSnapshot[context.line][forecastDRS[5]] - sum6, 0)
                        });

                        log.debug({
                            title: 'ForecastDRS Changed',
                            details: 'Set ' + forecastDRS[5] + ' on line ' + context.line + ' to value: ' + Math.max(forecastDRSSnapshot[context.line][forecastDRS[5]] - sum6, 0) + ' (fieldChanged, else block)'
                        });

                        var sum7 = 0;
                        for (var i = 18; i < 21; i++) {
                            sum7 += Number(currentRecord.getCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: fieldIdsToCheck[i]
                            })) || 0;
                        }

                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: forecastDRS[6],
                            value: Math.max(forecastDRSSnapshot[context.line][forecastDRS[6]] - sum7, 0)
                        });

                        log.debug({
                            title: 'ForecastDRS Changed',
                            details: 'Set ' + forecastDRS[6] + ' on line ' + context.line + ' to value: ' + Math.max(forecastDRSSnapshot[context.line][forecastDRS[6]] - sum7, 0) + ' (fieldChanged, else block)'
                        });

                        var sum8 = 0;
                        for (var i = 21; i < 24; i++) {
                            sum8 += Number(currentRecord.getCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: fieldIdsToCheck[i]
                            })) || 0;
                        }

                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: forecastDRS[7],
                            value: Math.max(forecastDRSSnapshot[context.line][forecastDRS[7]] - sum8, 0)
                        });

                        log.debug({
                            title: 'ForecastDRS Changed',
                            details: 'Set ' + forecastDRS[7] + ' on line ' + context.line + ' to value: ' + Math.max(forecastDRSSnapshot[context.line][forecastDRS[7]] - sum8, 0) + ' (fieldChanged, else block)'
                        });

                        var sum9 = 0;
                        for (var i = 24; i < 27; i++) {
                            sum9 += Number(currentRecord.getCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: fieldIdsToCheck[i]
                            })) || 0;
                        }

                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: forecastDRS[8],
                            value: Math.max(forecastDRSSnapshot[context.line][forecastDRS[8]] - sum9, 0)
                        });

                        log.debug({
                            title: 'ForecastDRS Changed',
                            details: 'Set ' + forecastDRS[8] + ' on line ' + context.line + ' to value: ' + Math.max(forecastDRSSnapshot[context.line][forecastDRS[8]] - sum9, 0) + ' (fieldChanged, else block)'
                        });

                        var sum10 = 0;
                        for (var i = 27; i < 30; i++) {
                            sum10 += Number(currentRecord.getCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: fieldIdsToCheck[i]
                            })) || 0;
                        }

                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: forecastDRS[9],
                            value: Math.max(forecastDRSSnapshot[context.line][forecastDRS[9]] - sum10, 0)
                        });

                        log.debug({
                            title: 'ForecastDRS Changed',
                            details: 'Set ' + forecastDRS[9] + ' on line ' + context.line + ' to value: ' + Math.max(forecastDRSSnapshot[context.line][forecastDRS[9]] - sum10, 0) + ' (fieldChanged, else block)'
                        });

                        total -= newForecastValue;

                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord995',
                            value: total
                        });
                    }
                    isFieldChangeScriptActive = true;
                }
            }
            isFieldChangeScriptActive = true;
        }

        var fieldIndex = forecastDRS.indexOf(context.fieldId);
        if (fieldIndex !== -1) {
            var line = currentRecord.getCurrentSublistIndex({
                sublistId: sublistId
            });
            var value = currentRecord.getCurrentSublistValue({
                sublistId: sublistId,
                fieldId: context.fieldId
            });
            var totalForecastValue = currentRecord.getCurrentSublistValue({
                sublistId: sublistId,
                fieldId: 'custrecord995'
            });
            isFieldChangeScriptActive = false;
            // Sum all forecastDRS field values for this line
            var forecastSum = 0;
            forecastDRS.forEach(function (forecastFieldId) {
                forecastSum += Number(currentRecord.getCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: forecastFieldId
                })) || 0;
            });
            currentRecord.setCurrentSublistValue({
                sublistId: sublistId,
                fieldId: 'custrecord995',
                value: forecastSum
            });
            captureForecastDRSSnapshot(currentRecord, line, context.fieldId, value, true);
            isFieldChangeScriptActive = true;
        }
    }

    // Clear sublist lines function
    function clearSublist(currentRecord) {
        var lineCount = currentRecord.getLineCount({
            sublistId: sublistId
        });
        for (var i = lineCount - 1; i >= 0; i--) {
            currentRecord.removeLine({
                sublistId: sublistId,
                line: i
            });
        }
    }

    // Load sublist data
    function loadSublistData(currentRecord, customer, contextMode) {
        try {
            customer = currentRecord.getValue({
                fieldId: 'custrecord782'
            });

            var IPDDRS = currentRecord.getValue({
                fieldId: 'custrecord_ipd'
            });

            var baseFilters = [
                search.createFilter({
                    name: 'type',
                    operator: search.Operator.ANYOF,
                    values: ['SalesOrd']
                }),
                search.createFilter({
                    name: 'status',
                    operator: search.Operator.ANYOF,
                    values: ['SalesOrd:D', 'SalesOrd:E', 'SalesOrd:B'],
                }),
                search.createFilter({
                    name: 'mainline',
                    operator: search.Operator.IS,
                    values: ['F']
                }),
                search.createFilter({
                    name: 'subsidiary',
                    operator: search.Operator.ANYOF,
                    values: ['14']
                }),
                search.createFilter({
                    name: 'vendtype',
                    operator: search.Operator.NONEOF,
                    values: ['3']
                }),
                search.createFilter({
                    name: 'formulanumeric',
                    operator: search.Operator.NOTEQUALTO,
                    values: ['0'],
                    formula: '{quantity}-{quantityshiprecv}'
                }),
                search.createFilter({
                    name: 'closed',
                    operator: search.Operator.IS,
                    values: ['F']
                }),
                search.createFilter({
                    name: 'custbody16',
                    operator: search.Operator.ANYOF,
                    values: ['2']
                }),
                search.createFilter({
                    name: 'entity',
                    operator: search.Operator.ANYOF,
                    values: [customer]
                })
            ];

            /* var IPDFilters = [
                ['type', 'anyof', 'SalesOrd'],
                'AND',
                ['subsidiary', 'anyof', '14'],
                'AND',
                ['status', 'anyof', ['SalesOrd:D', 'SalesOrd:E', 'SalesOrd:B']],
                'AND',
                ['mainline', 'is', 'F'],
                'AND',
                ['vendtype', 'noneof', '3'],
                'AND',
                ['quantity', 'notequalto', '0'],
                'AND',
                ['closed', 'is', 'F'],
                'AND',
                ['customform', 'anyof', '647'],
                'AND',
                ['entity', 'anyof', customer],
                'AND',
                ['tranid', 'doesnotcontain', 'SO-SFLI-']
            ] */

            var IPDFilters = [
                search.createFilter({
                    name: 'type',
                    operator: search.Operator.ANYOF,
                    values: ['SalesOrd']
                }),
                search.createFilter({
                    name: 'subsidiary',
                    operator: search.Operator.ANYOF,
                    values: ['14']
                }),
                search.createFilter({
                    name: 'status',
                    operator: search.Operator.ANYOF,
                    values: ['SalesOrd:D', 'SalesOrd:E', 'SalesOrd:B']
                }),
                search.createFilter({
                    name: 'mainline',
                    operator: search.Operator.IS,
                    values: ['F']
                }),
                search.createFilter({
                    name: 'vendtype',
                    operator: search.Operator.NONEOF,
                    values: ['3']
                }),
                search.createFilter({
                    name: 'quantity',
                    operator: search.Operator.NOTEQUALTO,
                    values: ['0']
                }),
                search.createFilter({
                    name: 'closed',
                    operator: search.Operator.IS,
                    values: ['F']
                }),
                search.createFilter({
                    name: 'customform',
                    operator: search.Operator.ANYOF,
                    values: ['647']
                }),
                search.createFilter({
                    name: 'entity',
                    operator: search.Operator.ANYOF,
                    values: [customer]
                }),
                search.createFilter({
                    name: 'tranid',
                    operator: search.Operator.DOESNOTCONTAIN,
                    values: ['SO-SFLI-']
                })
            ];

            var finalFilters = '';

            if (IPDDRS) {
                finalFilters = IPDFilters;
            } else {
                finalFilters = baseFilters;
            }

            salesorderSearchObj = search.create({
                type: 'salesorder',
                filters: finalFilters,
                columns: [
                    search.createColumn({
                        name: 'tranid',
                        summary: search.Summary.GROUP,
                        label: 'Sales Order No.',
                        sort: search.Sort.ASC
                    }),
                    search.createColumn({
                        name: 'entity',
                        summary: search.Summary.GROUP,
                        label: 'Customer'
                    }),
                    search.createColumn({
                        name: 'item',
                        summary: search.Summary.GROUP,
                        label: 'Item',
                        sort: search.Sort.ASC
                    }),
                    search.createColumn({
                        name: 'salesdescription',
                        join: 'item',
                        summary: search.Summary.GROUP,
                        label: 'Description'
                    }),
                    search.createColumn({
                        name: 'formulatext',
                        summary: search.Summary.GROUP,
                        label: 'Unique ID',
                        formula: 'CONCAT({internalid},{item.internalid})'
                    }),
                    search.createColumn({
                        name: 'formulanumeric',
                        summary: search.Summary.SUM,
                        label: 'Formula (Numeric)',
                        formula: '{quantity}-{quantityshiprecv}'
                    }),
                    search.createColumn({
                        name: 'custcol47',
                        summary: search.Summary.GROUP,
                        label: 'remaining'
                    }),
                    search.createColumn({
                        name: 'line',
                        summary: search.Summary.GROUP,
                        label: 'Line'
                    }),
                    search.createColumn({
                        name: 'isinactive',
                        join: 'item',
                        summary: search.Summary.GROUP,
                        label: 'Item Inactive'
                    })
                ]
            });

            var SOResults = collectSearchResults(salesorderSearchObj, 100);

            var results = {}; // Dictionary to store results

            SOResults.forEach(function (result) {
                var itemCode = result.getText({
                    name: 'item',
                    summary: search.Summary.GROUP
                });

                var itemId = result.getValue({
                    name: 'item',
                    summary: search.Summary.GROUP
                });

                var itemDescription = result.getValue({
                    name: 'salesdescription',
                    join: 'item',
                    summary: search.Summary.GROUP
                });

                var quantity = parseFloat(result.getValue({
                    name: 'formulanumeric',
                    summary: search.Summary.SUM,
                    formula: '{quantity}-{quantityshiprecv}'
                })) || 0;

                var salesOrderId = result.getValue({
                    name: 'tranid',
                    summary: search.Summary.GROUP
                });

                var remaining = parseFloat(result.getValue({
                    name: 'custcol47',
                    summary: search.Summary.SUM
                })) || 0;

                var line = result.getValue({
                    name: 'line',
                    summary: search.Summary.GROUP
                });

                var isActive = isSearchResultItemActive(result);

                // Ensure the item exists in the dictionary
                if (!results[itemId]) {
                    results[itemId] = {
                        "Item ID": itemId,
                        "Item Code": itemCode,
                        "Item Description": itemDescription,
                        "Is Active": isActive,
                        "Quantity": [],
                        "Total Quantity": 0,
                        "Remaining": remaining,
                        "Sales Orders": [],
                        "Line no.": []
                    };
                }
                if (IPDDRS) {
                    results[itemId]["Sales Orders"].push(salesOrderId);
                    results[itemId]["Quantity"].push(remaining);
                    results[itemId]["Line no."].push(line);
                } else {
                    // Add quantity to the total
                    results[itemId]["Total Quantity"] += quantity;

                    // Append Sales Order ID if not already present
                    if (!results[itemId]["Sales Orders"].includes(salesOrderId)) {
                        results[itemId]["Sales Orders"].push(salesOrderId);
                        results[itemId]["Line no."].push(line);
                    }
                }

            });

            log.debug("Formatted SO Search Results", JSON.stringify(results));

            // Process search results: Add or update sublist lines, and track matches
            Object.keys(results).forEach(function (itemId) {
                var itemData = results[itemId];
                log.debug({
                    title: 'Processing Item',
                    details: 'Item ID: ' + itemId + ', Item Data: ' + JSON.stringify(itemData)
                });
                // Only process if item is active
                if (itemData["Is Active"]) {
                    if (!checkAndUpdateSublist(currentRecord, itemData, 'SO', customer, IPDDRS)) {
                        populateSublistLine(currentRecord, itemData, contextMode, 'SO', customer, IPDDRS);
                    }
                } else {
                    log.debug({
                        title: 'Inactive Item Skipped',
                        details: 'Item ID: ' + itemId + ' is inactive and will not be added/updated in sublist.'
                    });
                }
            });

            if (searchFulfillment) {
                loadItemFulfillment(currentRecord, customer)
            }

            setSublistValuesOnAllLines(currentRecord, {
                custrecord856: currentDate.getFullYear()
            });

            if (contextMode === 'edit') {
                cleanDeduplicateAndTally(currentRecord, results);
            }

            disableFields(currentRecord);

            isFieldChangeScriptActive = true
        } catch (e) {
            throw e;
        }
    }

    // Load Item Fulfillment
    function loadItemFulfillment(currentRecord, customer) {
        var baseFilters = [
            search.createFilter({
                name: 'type',
                operator: search.Operator.ANYOF,
                values: ['ItemShip']
            }),
            search.createFilter({
                name: 'status',
                operator: search.Operator.ANYOF,
                values: ['ItemShip:C']
            }),
            search.createFilter({
                name: 'shipping',
                operator: search.Operator.IS,
                values: ['F']
            }),
            search.createFilter({
                name: 'taxline',
                operator: search.Operator.IS,
                values: ['F']
            }),
            search.createFilter({
                name: 'accounttype',
                operator: search.Operator.ANYOF,
                values: ['@NONE@']
            }),
            search.createFilter({
                name: 'subsidiary',
                operator: search.Operator.ANYOF,
                values: ['14']
            }),
            /* search.createFilter({
                name: 'status',
                operator: search.Operator.ANYOF,
                values: ['SalesOrd:D', 'SalesOrd:E', 'SalesOrd:B'],
                join: 'createdfrom'
            }), */
            search.createFilter({
                name: 'custbody16',
                operator: search.Operator.ANYOF,
                values: ['2'],
                join: 'createdfrom'
            }),
            search.createFilter({
                name: 'trandate',
                operator: search.Operator.WITHIN,
                values: ['thismonth']
            }),
            search.createFilter({
                name: 'mainname',
                operator: search.Operator.ANYOF,
                values: [customer]
            })
        ];

        var IPDFilters = [
            search.createFilter({
                name: 'type',
                operator: search.Operator.ANYOF,
                values: ['ItemShip']
            }),
            search.createFilter({
                name: 'status',
                operator: search.Operator.ANYOF,
                values: ['ItemShip:C']
            }),
            search.createFilter({
                name: 'shipping',
                operator: search.Operator.IS,
                values: ['F']
            }),
            search.createFilter({
                name: 'taxline',
                operator: search.Operator.IS,
                values: ['F']
            }),
            search.createFilter({
                name: 'accounttype',
                operator: search.Operator.ANYOF,
                values: ['@NONE@']
            }),
            search.createFilter({
                name: 'subsidiary',
                operator: search.Operator.ANYOF,
                values: ['14']
            }),
            /* search.createFilter({
                name: 'status',
                operator: search.Operator.ANYOF,
                values: ['SalesOrd:D', 'SalesOrd:E', 'SalesOrd:B'],
                join: 'createdfrom'
            }), */
            search.createFilter({
                name: 'custbody16',
                operator: search.Operator.NONEOF,
                values: ['2'],
                join: 'createdfrom'
            }),
            search.createFilter({
                name: 'trandate',
                operator: search.Operator.WITHIN,
                values: ['thismonth']
            }),
            search.createFilter({
                name: 'mainname',
                operator: search.Operator.ANYOF,
                values: [customer]
            })
        ];

        var IPDDRS = currentRecord.getValue({
            fieldId: 'custrecord_ipd'
        });

        if (IPDDRS) {
            finalFilters = IPDFilters;
        } else {
            finalFilters = baseFilters;
        }

        fulfillmentSearchObj = search.create({
            type: 'itemfulfillment',
            filters: finalFilters,
            columns: [{
                name: "item",
                summary: "GROUP"
            }, {
                name: "salesdescription",
                join: "item",
                summary: "GROUP"
            }, {
                name: "quantity",
                summary: "SUM"
            }, {
                name: "createdfrom",
                summary: "GROUP"
            }, {
                name: "mainname",
                summary: "GROUP"
            }, {
                name: "isinactive",
                join: "item",
                summary: "GROUP"
            }]
        })

        var DRResults = collectSearchResults(fulfillmentSearchObj, 100);

        var results = [];
        isFieldChangeScriptActive = false;

        DRResults.forEach(function (result) {
            results.push({
                item: result.getText({
                    name: 'item',
                    summary: search.Summary.GROUP
                }),
                description: result.getValue({
                    name: 'salesdescription',
                    join: 'item',
                    summary: search.Summary.GROUP
                }),
                quantity: result.getValue({
                    name: 'quantity',
                    summary: search.Summary.SUM
                }),
                createdFrom: result.getText({
                    name: 'createdfrom',
                    summary: search.Summary.GROUP
                }).split('#')[1],
                customer: result.getText({
                    name: 'mainname',
                    summary: search.Summary.GROUP
                }),
                isActive: isSearchResultItemActive(result)
            });
        });

        log.debug('DR Search Results', JSON.stringify(results));

        // Process search results: Add or update sublist lines, and track matches
        DRResults.forEach(function (result) {
            if (!isSearchResultItemActive(result)) {
                return;
            }
            if (!checkAndUpdateSublist(currentRecord, result, 'DR', customer, IPDDRS)) {
                // If result is not found in sublist, add a new line
                populateSublistLine(currentRecord, result, contextMode, 'DR', customer, IPDDRS);
            }
        });

    }

    // Update checkAndUpdateSublist to add log.debugs for updates and conditions
    function checkAndUpdateSublist(currentRecord, results, recType, customer, IPDDRS) {
        var lineCount = currentRecord.getLineCount({
            sublistId: sublistId
        });

        log.debug({
            title: 'checkAndUpdateSublist Entry',
            details: 'recType: ' + recType + ', customer: ' + customer + ', IPDDRS: ' + IPDDRS + ', lineCount: ' + lineCount
        });

        for (var i = 0; i < lineCount; i++) {
            var currentSO = currentRecord.getSublistText({
                sublistId: sublistId,
                fieldId: 'custrecord786',
                line: i
            });
            var currentItem = currentRecord.getSublistText({
                sublistId: sublistId,
                fieldId: 'custrecord784',
                line: i
            });
            var currentItemId = currentRecord.getSublistValue({
                sublistId: sublistId,
                fieldId: 'custrecord784',
                line: i
            });
            var totalDRquantity = currentRecord.getSublistValue({
                sublistId: sublistId,
                fieldId: 'custrecord835',
                line: i
            });
            var currentComponents = currentRecord.getSublistValue({
                sublistId: sublistId,
                fieldId: 'custrecord857',
                line: i
            });
            var lineUniqueId = currentRecord.getSublistValue({
                sublistId: sublistId,
                fieldId: 'custrecord1386',
                line: i
            });

            // If there is a match, update and commit the sublist
            if (currentSO && currentItem) {
                if (recType === 'DR') {
                    var resultItemText = results.getText({
                        name: 'item',
                        summary: search.Summary.GROUP
                    });
                    var resultQty = parseInt(results.getValue({
                        name: 'quantity',
                        summary: search.Summary.SUM
                    })) || 0;
                    var resultSO = results.getText({
                        name: 'createdfrom',
                        summary: search.Summary.GROUP
                    }).split('#')[1];

                    if (currentItem === resultItemText) {
                        log.debug({
                            title: 'DR Match Condition',
                            details: 'Matching item found on line ' + i + ': ' + currentItem
                        });

                        currentRecord.selectLine({
                            sublistId: sublistId,
                            line: i
                        });

                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord933',
                            value: 0
                        });

                        // Update custrecord845 (previous DR) or keep existing if present
                        if (totalDRquantity == null) {
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord845',
                                value: resultQty
                            });
                            log.debug({
                                title: 'item [' + currentItem + '] prev DR = 0, set custrecord845',
                                details: 'custrecord845 set to ' + resultQty + ' for line ' + i
                            });
                        } else {
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord845',
                                value: totalDRquantity
                            });
                            log.debug({
                                title: 'item [' + currentItem + '] prev DR exists, keep custrecord845',
                                details: 'custrecord845 kept as ' + totalDRquantity + ' for line ' + i
                            });
                        }

                        log.debug({
                            title: 'item [' + currentItem + '] comparing SOs',
                            details: 'currentSO: ' + currentSO + ', resultSO: ' + resultSO
                        });

                        if (currentSO == resultSO) {
                            // Set total DR for this line (custrecord835)
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord835',
                                value: resultQty
                            });
                            log.debug({
                                title: 'item [' + currentItem + '] set current total DR',
                                details: 'custrecord835 set to ' + resultQty + ' for line ' + i
                            });
                        } else {
                            // If SO matches, accumulate the DR quantity
                            var newTotalDR = (Number(totalDRquantity) || 0) + resultQty;
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord835',
                                value: newTotalDR
                            });
                            log.debug({
                                title: 'item [' + currentItem + '] accumulated current total DR',
                                details: 'custrecord835 updated to ' + newTotalDR + ' for line ' + i
                            });
                        }

                        // Retrieve values to compute gap
                        var prevTotalDR = Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord845'
                        })) || 0;

                        var totalDR = Number(currentRecord.getCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord835'
                        })) || 0;

                        var gap = totalDR - prevTotalDR;

                        log.debug({
                            title: 'Computed gap',
                            details: 'prevTotalDR: ' + prevTotalDR + ', totalDR: ' + totalDR + ', gap: ' + gap
                        });

                        // Iterate through forecastable fields
                        /* fieldIdsToCheck.some(function (fieldId) {
                            var fieldValue = Number(currentRecord.getCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: fieldId
                            })) || 0;

                            var fieldIndex = fieldIdsToCheck.indexOf(fieldId);
                            var forecastIndex = null;
                            var forecastFieldId = null;
                            var forecastFieldValue = null;

                            if (fieldIndex !== -1) {
                                if (fieldIndex >= 27 && fieldIndex <= 30) {
                                    forecastIndex = 8; // matches the script's mapping for the last forecast bucket
                                } else {
                                    forecastIndex = Math.floor(fieldIndex / 3);
                                }

                                if (forecastIndex >= 0 && forecastIndex < forecastDRS.length) {
                                    forecastFieldId = forecastDRS[forecastIndex];
                                    forecastFieldValue = Number(currentRecord.getCurrentSublistValue({
                                        sublistId: sublistId,
                                        fieldId: forecastFieldId
                                    })) || 0;
                                }
                            }

                            log.debug({
                                title: 'Processing field',
                                details: 'fieldId: ' + fieldId + ', index: ' + fieldIndex + ', fieldValue: ' + fieldValue + ', currentGap: ' + gap
                            });

                            // If we need to subtract allocation due to gap
                            if (gap > 0) {
                                if (fieldValue < gap && fieldValue > 0) {
                                    log.debug({
                                        title: 'Field lesser than gap',
                                        details: 'Reducing field ' + fieldIndex + ' from ' + fieldValue + ' to 0; decreasing gap by ' + fieldValue + ' (new gap will be ' + (gap - fieldValue) + ')'
                                    });

                                    currentRecord.setCurrentSublistValue({
                                        sublistId: sublistId,
                                        fieldId: fieldId,
                                        value: 0
                                    });

                                    gap -= fieldValue;

                                    if (forecastFieldValue !== null && forecastFieldId !== null) {
                                        var newForecastVal = Math.max(parseInt(forecastFieldValue - fieldValue), 0);
                                        currentRecord.setCurrentSublistValue({
                                            sublistId: sublistId,
                                            fieldId: forecastFieldId,
                                            value: newForecastVal
                                        });                                        
                                    } else {                                        
                                    }
                                } else if (fieldValue >= gap) {
                                    log.debug({
                                        title: 'Field greater or equal to gap',
                                        details: 'Reducing field ' + fieldIndex + ' from ' + fieldValue + ' to ' + (fieldValue - gap) + '; gap consumed: ' + gap
                                    });

                                    currentRecord.setCurrentSublistValue({
                                        sublistId: sublistId,
                                        fieldId: fieldId,
                                        value: parseInt(fieldValue - gap)
                                    });

                                    if (forecastFieldValue !== null && forecastFieldId !== null) {
                                        var newForecastVal2 = Math.max(parseInt(forecastFieldValue - gap), 0);
                                        currentRecord.setCurrentSublistValue({
                                            sublistId: sublistId,
                                            fieldId: forecastFieldId,
                                            value: newForecastVal2
                                        });                                        
                                    } else {                                        
                                    }

                                    gap = 0;
                                }
                            } else if (gap < 0) {
                                // This logic exists in the original script: if gap < 0, clear the field and forecast
                                log.debug({
                                    title: 'Gap negative',
                                    details: 'gap < 0, setting ' + fieldId + ' to 0 and clearing forecast ' + forecastFieldId
                                });

                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: fieldId,
                                    value: 0
                                });

                                if (forecastFieldValue !== null && forecastFieldId !== null) {
                                    currentRecord.setCurrentSublistValue({
                                        sublistId: sublistId,
                                        fieldId: forecastFieldId,
                                        value: 0
                                    });
                                }
                                gap = 0;
                            }

                            return gap === 0;
                        }); */

                        currentRecord.commitLine({
                            sublistId: sublistId
                        });

                        log.debug({
                            title: 'Committed Sublist Line',
                            details: 'Line ' + i + ' committed. Final gap: ' + gap
                        });

                        return true; // Match found
                    }
                } else if (recType === 'SO') {
                    for (var key in results) {
                        if (results.hasOwnProperty(key) && key == 'Item ID') {
                            if (currentItem == results['Item Code']) {
                                currentRecord.selectLine({
                                    sublistId: sublistId,
                                    line: i
                                });

                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord1016',
                                    value: currentItemId
                                });

                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord836',
                                    value: customer
                                });

                                populate = false;

                                var salesOrders = results["Sales Orders"];

                                log.debug({
                                    title: 'salesOrders',
                                    details: salesOrders
                                });

                                if (!currentComponents) {
                                    currentRecord.setCurrentSublistValue({
                                        sublistId: sublistId,
                                        fieldId: 'custrecord857',
                                        value: getMemberItems(currentItemId)
                                    });
                                }
                                // Update Total DRS
                                var sumTotal = 0;
                                for (var k = 0; k < fieldIdsToCheck.length; k++) {
                                    var fieldId = fieldIdsToCheck[k];
                                    var value = currentRecord.getSublistValue({
                                        sublistId: sublistId,
                                        fieldId: fieldId,
                                        line: i
                                    });
                                    var numValue = Number(value) || 0;
                                    sumTotal += numValue;
                                }
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord996',
                                    value: sumTotal
                                });

                                var currentSOIndex = salesOrders.indexOf(currentSO);

                                log.debug({
                                    title: 'SO Match Check',
                                    details: 'currentSO: ' + currentSO + ', salesOrders: ' + salesOrders + ', currentSOIndex: ' + currentSOIndex
                                });

                                if (salesOrders.includes(currentSO) && currentSOIndex !== -1 && !IPDDRS) {
                                    log.debug({
                                        title: 'SO match found',
                                        details: 'Current SO: ' + currentSO + ' is in salesOrders: ' + salesOrders
                                    });
                                    log.debug({
                                        title: 'Setting Sales Order and Line No.',
                                        details: 'Setting custrecord786 to ' + currentSO + ' and custrecord1386 to ' + results["Line no."][currentSOIndex]
                                    });
                                    if (!lineUniqueId && results["Line no."][currentSOIndex]) {
                                        currentRecord.setCurrentSublistValue({
                                            sublistId: sublistId,
                                            fieldId: 'custrecord1386',
                                            value: results["Line no."][currentSOIndex]
                                        });
                                    }
                                    currentRecord.commitLine({
                                        sublistId: sublistId
                                    });

                                    log.debug({
                                        title: 'SO Line Updated',
                                        details: 'Line ' + i + ' updated for item: ' + currentItem
                                    });

                                    return true;
                                } else if (salesOrders.includes(currentSO) && currentSOIndex == -1 && IPDDRS) {
                                    log.debug({
                                        title: 'lineUniqueId and results["Line no."][currentSOIndex]',
                                        details: 'lineUniqueId: ' + lineUniqueId + ', results["Line no."][currentSOIndex]: ' + results["Line no."][currentSOIndex]
                                    })
                                    for (var j = 0; j < results["Line no."].length; j++) {
                                        if (lineUniqueId == results["Line no."][j]) {
                                            log.debug({
                                                title: 'SO match found',
                                                details: 'Current SO: ' + currentSO + ' is in salesOrders: ' + salesOrders
                                            });
                                            log.debug({
                                                title: 'Setting Sales Order and Line No.',
                                                details: 'Setting custrecord786 to ' + currentSO + ' and custrecord1386 to ' + results["Line no."][currentSOIndex]
                                            });
                                            if (!lineUniqueId && results["Line no."][currentSOIndex]) {
                                                currentRecord.setCurrentSublistValue({
                                                    sublistId: sublistId,
                                                    fieldId: 'custrecord1386',
                                                    value: results["Line no."][currentSOIndex]
                                                });
                                            }
                                            currentRecord.commitLine({
                                                sublistId: sublistId
                                            });

                                            log.debug({
                                                title: 'SO Line Updated',
                                                details: 'Line ' + i + ' updated for item: ' + currentItem
                                            });

                                            return true;
                                        } else {
                                            isFieldChangeScriptActive = false;
                                            currentRecord.selectNewLine({
                                                sublistId: sublistId
                                            });
                                            currentRecord.setCurrentSublistValue({
                                                sublistId: sublistId,
                                                fieldId: 'custrecord784',
                                                value: results[key]
                                            });
                                            currentRecord.setCurrentSublistValue({
                                                sublistId: sublistId,
                                                fieldId: 'custrecord857',
                                                value: getMemberItems(results[key])
                                            });
                                            currentRecord.setCurrentSublistValue({
                                                sublistId: sublistId,
                                                fieldId: 'custrecord785',
                                                value: results["Item Description"]
                                            });
                                            currentRecord.setCurrentSublistText({
                                                sublistId: sublistId,
                                                fieldId: 'custrecord786',
                                                text: results["Sales Orders"]
                                            });
                                            currentRecord.setCurrentSublistValue({
                                                sublistId: sublistId,
                                                fieldId: 'custrecord1386',
                                                value: results["Line no."]
                                            });
                                            currentRecord.setCurrentSublistValue({
                                                sublistId: sublistId,
                                                fieldId: 'custrecord1241',
                                                value: results["Quantity"]
                                            });
                                            currentRecord.setCurrentSublistValue({
                                                sublistId: sublistId,
                                                fieldId: 'custrecord835',
                                                value: 0
                                            });
                                            currentRecord.setCurrentSublistValue({
                                                sublistId: sublistId,
                                                fieldId: 'custrecord845',
                                                value: 0
                                            });
                                            currentRecord.setCurrentSublistValue({
                                                sublistId: sublistId,
                                                fieldId: 'custrecord836',
                                                value: customer
                                            });
                                            var month = currentRecord.getValue({
                                                fieldId: 'custrecord837'
                                            });
                                            currentRecord.setCurrentSublistValue({
                                                sublistId: sublistId,
                                                fieldId: 'custrecord846',
                                                value: month
                                            });

                                            var month = currentRecord.getValue({
                                                fieldId: 'custrecord837'
                                            });
                                            currentRecord.setCurrentSublistValue({
                                                sublistId: sublistId,
                                                fieldId: 'custrecord846',
                                                value: month
                                            });

                                            initializeSublistFieldsToZero(currentRecord, contextMode, recType);
                                            currentRecord.commitLine({
                                                sublistId: sublistId
                                            });
                                            log.debug({
                                                title: 'populateSublistLine Commit',
                                                details: 'Line committed for recType: ' + recType + ', contextMode: ' + contextMode
                                            });
                                            isFieldChangeScriptActive = true;
                                        }
                                        return true;
                                    }
                                } else {
                                    var replacementSO = results["Sales Orders"].length > 0 ? results["Sales Orders"][0] : null;
                                    var replacementLineNo = results["Line no."].length > 0 ? results["Line no."][0] : null;

                                    if (!IPDDRS) {
                                        log.debug({
                                            title: 'SO closed',
                                            details: 'replacement SO: ' + replacementSO
                                        });
                                        if (replacementSO) {
                                            currentRecord.setCurrentSublistValue({
                                                sublistId: sublistId,
                                                fieldId: 'custrecord786',
                                                value: replacementSO
                                            });

                                            currentRecord.setCurrentSublistValue({
                                                sublistId: sublistId,
                                                fieldId: 'custrecord1386',
                                                value: replacementLineNo
                                            });
                                        }

                                        currentRecord.commitLine({
                                            sublistId: sublistId
                                        });

                                        log.debug({
                                            title: 'SO Line Updated with Replacement',
                                            details: 'Line ' + i + ' updated for item: ' + currentItem + ' with replacement SO'
                                        });
                                    }
                                }

                                break;
                            }
                        }
                    }
                }
                /* else if (recType === 'SO') {
                    for (var key in results) {
                        if (!results.hasOwnProperty(key) || key !== 'Item ID')
                            continue;
 
                        if (currentItem !== results["Item Code"])
                            continue;
 
                        var salesOrders = results["Sales Orders"] || [];
                        var lineNos = results["Line no."] || [];
 
                        // Update Total DRS
                        var sumTotal = 0;
                        for (var k = 0; k < fieldIdsToCheck.length; k++) {
                            var fieldId = fieldIdsToCheck[k];
                            var value = currentRecord.getSublistValue({
                                sublistId: sublistId,
                                fieldId: fieldId,
                                line: i
                            });
                            var numValue = Number(value) || 0;
                            sumTotal += numValue;
                        }
                        log.debug({
                            title: 'Calculated sumTotal for Total DR',
                            details: 'sumTotal: ' + sumTotal
                        });
                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord996',
                            value: sumTotal
                        });
 
                        //---------------------------------------
                        // Build map of existing SO lines
                        //---------------------------------------
 
                        var existingSOLines = {};
 
                        for (var x = 0; x < lineCount; x++) {
                            var itemText = currentRecord.getSublistText({
                                sublistId: sublistId,
                                fieldId: 'custrecord784',
                                line: x
                            });
 
                            if (itemText !== currentItem)
                                continue;
 
                            var soText = currentRecord.getSublistText({
                                sublistId: sublistId,
                                fieldId: 'custrecord786',
                                line: x
                            });
 
                            existingSOLines[soText] = x;
                        }
 
                        //---------------------------------------
                        // Process every SO
                        //---------------------------------------
 
                        for (var soIndex = 0; soIndex < salesOrders.length; soIndex++) {
                            var so = salesOrders[soIndex];
                            var lineNo = lineNos[soIndex];
 
                            //-----------------------------------
                            // Existing line?
                            //-----------------------------------
 
                            if (existingSOLines.hasOwnProperty(so) ) {
                                var line = existingSOLines[so];
 
                                currentRecord.selectLine({
                                    sublistId: sublistId,
                                    line: line
                                });
 
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord1016',
                                    value: currentItemId
                                });
 
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord836',
                                    value: customer
                                });
 
                                if (!currentRecord.getCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord1386'
                                })) {
                                    currentRecord.setCurrentSublistValue({
                                        sublistId: sublistId,
                                        fieldId: 'custrecord1386',
                                        value: lineNo
                                    });
                                }
 
                                currentRecord.commitLine({
                                    sublistId: sublistId
                                });
 
                                log.debug('Updated Existing SO', so);
 
                            } else {
                                //-----------------------------------
                                // Create NEW line
                                //-----------------------------------
 
                                currentRecord.selectNewLine({
                                    sublistId: sublistId
                                });
 
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord784',
                                    value: currentItemId
                                });
 
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord785',
                                    value: results["Item Description"]
                                });
 
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord786',
                                    value: so
                                });
 
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord1386',
                                    value: lineNo
                                });
 
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord836',
                                    value: customer
                                });
 
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord857',
                                    value: getMemberItems(results["Item ID"])
                                });
 
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord1016',
                                    value: currentItemId
                                });
 
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord1241',
                                    value: 0
                                });
 
                                initializeSublistFieldsToZero(currentRecord, 'create', recType);
 
                                var month = currentRecord.getValue({
                                    fieldId: 'custrecord837'
                                });
 
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord846',
                                    value: month
                                });
 
                                currentRecord.commitLine({
                                    sublistId: sublistId
                                });
 
                                log.debug('Created New SO Line', so);
                            }
                        }
 
                        return true;
                    }
                } */
            }
        }

        log.debug({
            title: 'checkAndUpdateSublist Exit',
            details: 'No match found for recType: ' + recType + ', customer: ' + customer + ', IPDDRS: ' + IPDDRS
        });

        return false; // No match
    }

    // Update populateSublistLine to add log.debugs for adds and conditions
    function populateSublistLine(currentRecord, results, contextMode, recType, customer, IPDDRS) {
        isFieldChangeScriptActive = false;
        if (contextMode === 'edit') {
            if (recType == 'SO') {
                for (var key in results) {
                    if (results.hasOwnProperty(key) && key == 'Item ID') {
                        if (!IPDDRS) {
                            currentRecord.selectNewLine({
                                sublistId: sublistId
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord784',
                                value: results[key]
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord857',
                                value: getMemberItems(results[key])
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord785',
                                value: results["Item Description"]
                            });
                            currentRecord.setCurrentSublistText({
                                sublistId: sublistId,
                                fieldId: 'custrecord786',
                                text: results["Sales Orders"][0]
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord1386',
                                value: results["Line no."][0]
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord1241',
                                value: results["Remaining"]
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord835',
                                value: 0
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord845',
                                value: 0
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord836',
                                value: customer
                            });
                            var month = currentRecord.getValue({
                                fieldId: 'custrecord837'
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord846',
                                value: month
                            });
                            log.debug({
                                title: 'populateSublistLine SO Edit Single',
                                details: 'Item ID: ' + results[key] + ', Sales Order: ' + results["Sales Orders"][0] + ', Remaining: ' + results["Remaining"]
                            });

                            var month = currentRecord.getValue({
                                fieldId: 'custrecord837'
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord846',
                                value: month
                            });

                            initializeSublistFieldsToZero(currentRecord, contextMode, recType);
                            currentRecord.commitLine({
                                sublistId: sublistId
                            });
                            log.debug({
                                title: 'populateSublistLine Commit',
                                details: 'Line committed for recType: ' + recType + ', contextMode: ' + contextMode
                            });
                        } else {
                            for (i = 0; i < results["Sales Orders"].length; i++) {
                                currentRecord.selectNewLine({
                                    sublistId: sublistId
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord784',
                                    value: results[key]
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord857',
                                    value: getMemberItems(results[key])
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord785',
                                    value: results["Item Description"]
                                });
                                currentRecord.setCurrentSublistText({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord786',
                                    text: results["Sales Orders"][i]
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord1386',
                                    value: results["Line no."][i]
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord1241',
                                    value: results["Quantity"][i]
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord835',
                                    value: 0
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord845',
                                    value: 0
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord836',
                                    value: customer
                                });
                                var month = currentRecord.getValue({
                                    fieldId: 'custrecord837'
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord846',
                                    value: month
                                });

                                var month = currentRecord.getValue({
                                    fieldId: 'custrecord837'
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord846',
                                    value: month
                                });

                                initializeSublistFieldsToZero(currentRecord, contextMode, recType);
                                currentRecord.commitLine({
                                    sublistId: sublistId
                                });
                                log.debug({
                                    title: 'populateSublistLine Commit',
                                    details: 'Line committed for recType: ' + recType + ', contextMode: ' + contextMode
                                });
                            }
                        }

                        break;
                    }
                }
            } else if (recType == 'DR') {
                var itemId = results.getValue({
                    name: 'item',
                    summary: search.Summary.GROUP
                });
                currentRecord.selectNewLine({
                    sublistId: sublistId
                });
                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord784',
                    value: itemId
                });
                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord785',
                    value: results.getValue({
                        name: 'salesdescription',
                        join: 'item',
                        summary: search.Summary.GROUP
                    })
                });
                currentRecord.setCurrentSublistText({
                    sublistId: sublistId,
                    fieldId: 'custrecord786',
                    text: results.getText({
                        name: 'createdfrom',
                        summary: search.Summary.GROUP
                    }).split('#')[1]
                });
                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord857',
                    value: getMemberItems(itemId)
                });
                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord835',
                    value: 0
                });
                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord845',
                    value: 0
                });
                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord836',
                    value: customer
                });
                var month = currentRecord.getValue({
                    fieldId: 'custrecord837'
                });
                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord846',
                    value: month
                });
                log.debug({
                    title: 'populateSublistLine DR Edit',
                    details: 'itemId: ' + itemId
                });

                var month = currentRecord.getValue({
                    fieldId: 'custrecord837'
                });
                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord846',
                    value: month
                });

                initializeSublistFieldsToZero(currentRecord, contextMode, recType);
                currentRecord.commitLine({
                    sublistId: sublistId
                });
                log.debug({
                    title: 'populateSublistLine Commit',
                    details: 'Line committed for recType: ' + recType + ', contextMode: ' + contextMode
                });
            }
        } else if (contextMode === 'create') {
            if (recType == 'SO') {
                for (var key in results) {
                    if (results.hasOwnProperty(key) && key == 'Item ID') {
                        if (!IPDDRS) {
                            currentRecord.selectNewLine({
                                sublistId: sublistId
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord784',
                                value: results[key]
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord857',
                                value: getMemberItems(results[key])
                            });
                            currentRecord.setCurrentSublistText({
                                sublistId: sublistId,
                                fieldId: 'custrecord785',
                                text: results["Item Description"]
                            });
                            currentRecord.setCurrentSublistText({
                                sublistId: sublistId,
                                fieldId: 'custrecord786',
                                text: results["Sales Orders"][0]
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord1386',
                                value: results["Line no."][0]
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord1241',
                                value: results["Remaining"]
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord835',
                                value: 0
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord845',
                                value: 0
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord836',
                                value: customer
                            });

                            var month = currentRecord.getValue({
                                fieldId: 'custrecord837'
                            });
                            currentRecord.setCurrentSublistValue({
                                sublistId: sublistId,
                                fieldId: 'custrecord846',
                                value: month
                            });

                            initializeSublistFieldsToZero(currentRecord, contextMode, recType);
                            currentRecord.commitLine({
                                sublistId: sublistId
                            });
                            log.debug({
                                title: 'populateSublistLine Commit',
                                details: 'Line committed for recType: ' + recType + ', contextMode: ' + contextMode
                            });
                        } else {
                            for (var i = 0; i < results["Sales Orders"].length; i++) {
                                currentRecord.selectNewLine({
                                    sublistId: sublistId
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord784',
                                    value: results[key]
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord857',
                                    value: getMemberItems(results[key])
                                });
                                currentRecord.setCurrentSublistText({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord785',
                                    text: results["Item Description"]
                                });
                                currentRecord.setCurrentSublistText({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord786',
                                    text: results["Sales Orders"][i]
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord1386',
                                    value: results["Line no."][i]
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord1241',
                                    value: results["Quantity"][i]
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord835',
                                    value: 0
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord845',
                                    value: 0
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord836',
                                    value: customer
                                });

                                var month = currentRecord.getValue({
                                    fieldId: 'custrecord837'
                                });
                                currentRecord.setCurrentSublistValue({
                                    sublistId: sublistId,
                                    fieldId: 'custrecord846',
                                    value: month
                                });

                                initializeSublistFieldsToZero(currentRecord, contextMode, recType);
                                currentRecord.commitLine({
                                    sublistId: sublistId
                                });
                                log.debug({
                                    title: 'populateSublistLine Commit',
                                    details: 'Line committed for recType: ' + recType + ', contextMode: ' + contextMode
                                });
                            }
                        }
                    }
                }
                lineInitVal = true;
            } else if (recType == 'DR') {
                var itemId = results.getValue({
                    name: 'item',
                    summary: search.Summary.GROUP
                });
                currentRecord.selectNewLine({
                    sublistId: sublistId
                });
                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord784',
                    value: itemId
                });
                currentRecord.setCurrentSublistText({
                    sublistId: sublistId,
                    fieldId: 'custrecord785',
                    text: results.getValue({
                        name: 'salesdescription',
                        join: 'item',
                        summary: search.Summary.GROUP
                    })
                });
                currentRecord.setCurrentSublistText({
                    sublistId: sublistId,
                    fieldId: 'custrecord786',
                    text: results.getText({
                        name: 'createdfrom',
                        summary: search.Summary.GROUP
                    }).split('#')[1]
                });
                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord857',
                    value: getMemberItems(itemId)
                });
                var quantity = parseInt(results.getValue({
                    name: 'quantity',
                    summary: search.Summary.SUM
                }));

                if (!quantity) {
                    quantity = 0;
                }

                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord835',
                    value: quantity
                });
                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord836',
                    value: customer
                });

                var month = currentRecord.getValue({
                    fieldId: 'custrecord837'
                });
                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord846',
                    value: month
                });

                initializeSublistFieldsToZero(currentRecord, contextMode, recType);
                currentRecord.commitLine({
                    sublistId: sublistId
                });
                log.debug({
                    title: 'populateSublistLine Commit',
                    details: 'Line committed for recType: ' + recType + ', contextMode: ' + contextMode
                });
            }
        }

        populate = true;
        isFieldChangeScriptActive = true;
    }

    // Function to initialize sublist fields to zero
    function initializeSublistFieldsToZero(currentRecord, contextMode, recType) {
        fieldIdsToCheck.forEach(function (fieldId) {
            currentRecord.setCurrentSublistValue({
                sublistId: sublistId,
                fieldId: fieldId,
                value: 0
            });
        });

        forecastDRS.forEach(function (fieldId) {
            currentRecord.setCurrentSublistValue({
                sublistId: sublistId,
                fieldId: fieldId,
                value: 0
            });
        });

        currentRecord.setCurrentSublistValue({
            sublistId: sublistId,
            fieldId: 'custrecord933',
            value: 0
        });

        if (contextMode === 'create') {
            if (recType == 'SO') {
                currentRecord.setCurrentSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord835',
                    value: 0
                });
            }
            currentRecord.setCurrentSublistValue({
                sublistId: sublistId,
                fieldId: 'custrecord845',
                value: 0
            });
        }
    }

    // Function to fetch components or member items of an item
    function getMemberItems(itemId) {
        if (memberItemsCache.hasOwnProperty(itemId)) {
            return memberItemsCache[itemId];
        }

        var memberItems = [];

        try {
            var itemSearch = search.create({
                type: 'item',
                filters: [
                    ['internalid', 'is', itemId]
                ],
                columns: [
                    search.createColumn({
                        name: 'memberitem'
                    })
                ]
            });

            itemSearch.run().each(function (result) {
                memberItems.push(result.getValue({
                    name: 'memberitem'
                }));
                return true; // Continue iterating
            });
        } catch (e) {
            log.error('Error fetching member items', e.message);
        }

        memberItemsCache[itemId] = memberItems;
        return memberItems;
    }

    // Disable specific fields in sublist
    function disableFields(currentRecord) {
        var disableFieldIds = ['custrecord784', 'custrecord786', 'custrecord835', 'custrecord785', 'custrecord845', 'custrecord836', 'custrecord846', 'custrecord856', 'custrecord857', 'custrecord933', 'custrecord996', 'custrecord995'];

        /* for (var x = 0; x < currentDay - 1; x++) {
            disableFieldIds.push(fieldIdsToCheck[x]);
        } */

        var lineCount = currentRecord.getLineCount({
            sublistId: sublistId
        });

        disableFieldIds.forEach(function (fieldId) {
            for (var i = 0; i < lineCount; i++) {
                var field = currentRecord.getSublistField({
                    sublistId: sublistId,
                    fieldId: fieldId,
                    line: i
                });

                field.isDisabled = true;
            }
        });
    }

    /**
     * Cleans sublist lines and tallies balances:
     * 1. Removes lines whose item is not in results.
     * 2. If item is in results but SO is not, replaces SO or removes line.
     * 3. Removes duplicate lines where all fieldIdsToCheck, custrecord835, and custrecord845 sum to 0.
     * 4. Tallies balances for each line and sets custrecord933, skipping lines to be removed.
     */
    function cleanDeduplicateAndTally(currentRecord, results) {
        var lineCount = currentRecord.getLineCount({
            sublistId: sublistId
        });
        var linesToRemove = [];
        var seen = {};
        var IPDDRS = currentRecord.getValue({
            fieldId: 'custrecord_ipd'
        });

        log.debug({
            title: 'cleanDeduplicateAndTally',
            details: 'Starting with lineCount: ' + lineCount
        });

        for (var i = 0; i < lineCount; i++) {
            var itemId = currentRecord.getSublistValue({
                sublistId: sublistId,
                fieldId: 'custrecord784',
                line: i
            });
            var soText = currentRecord.getSublistText({
                sublistId: sublistId,
                fieldId: 'custrecord786',
                line: i
            });
            var soLineNo = currentRecord.getSublistValue({
                sublistId: sublistId,
                fieldId: 'custrecord1386',
                line: i
            });

            /* log.debug({
                title: 'Line Processing',
                details: 'Line: ' + i + ', itemId: ' + itemId + ', soText: ' + soText
            }); */

            // 1. Remove if item not in results
            if (!results[itemId]) {
                linesToRemove.push(i);
                continue;
            }

            // 2. Replace SO if needed, or remove if no replacement
            if (!IPDDRS) {
                var soList = results[itemId]["Sales Orders"] || [];
                if (!soList.includes(soText)) {
                    var replacementSO = soList.length > 0 ? soList[0] : null;
                    if (replacementSO) {
                        log.debug({
                            title: 'Replace SO',
                            details: 'Replacing SO for line ' + i + ' with ' + replacementSO
                        });
                        currentRecord.selectLine({
                            sublistId: sublistId,
                            line: i
                        });
                        currentRecord.setCurrentSublistValue({
                            sublistId: sublistId,
                            fieldId: 'custrecord786',
                            value: replacementSO
                        });
                        currentRecord.commitLine({
                            sublistId: sublistId
                        });
                    } else {
                        log.debug({
                            title: 'Remove Line',
                            details: 'No replacement SO, marking line ' + i + ' for removal'
                        });
                        linesToRemove.push(i);
                        continue;
                    }
                } else {
                    currentRecord.selectLine({
                        sublistId: sublistId,
                        line: i
                    });
                    currentRecord.commitLine({
                        sublistId: sublistId
                    });
                }
            }

            // 3. Remove duplicate zero lines (flip logic: check for duplicate first, then check sum)
            // if (!IPDDRS) {
            var key = itemId + '|' + soText + '|' + soLineNo;
            if (seen[key]) {
                // Already seen this key, check if this line is all zeros
                var sum = 0;
                for (var j = 0; j < fieldIdsToCheck.length; j++) {
                    sum += Number(currentRecord.getSublistValue({
                        sublistId: sublistId,
                        fieldId: fieldIdsToCheck[j],
                        line: i
                    }) || 0);
                }
                sum += Number(currentRecord.getSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord835',
                    line: i
                }) || 0);
                sum += Number(currentRecord.getSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord845',
                    line: i
                }) || 0);

                if (sum === 0) {
                    log.debug({
                        title: 'Remove Duplicate Zero Line: ' + key,
                        details: 'Duplicate zero line found at ' + i + ', marking for removal'
                    });
                    linesToRemove.push(i);
                    continue;
                } /* else if (seen[key + '_sum'] === 0) {
                        log.debug({
                            title: 'Remove Previous Zero Line: ' + key,
                            details: 'Previous line at ' + seen[key + '_line'] + ' was zero, removing it instead of current line ' + i
                        });
                        linesToRemove.push(seen[key + '_line']);
                        seen[key + '_sum'] = sum;
                        seen[key + '_line'] = i;
                    } */
            } else {
                seen[key] = true;

                var sum = 0;
                for (var j = 0; j < fieldIdsToCheck.length; j++) {
                    sum += Number(currentRecord.getSublistValue({
                        sublistId: sublistId,
                        fieldId: fieldIdsToCheck[j],
                        line: i
                    }) || 0);
                }

                seen[key + '_sum'] = sum;
                seen[key + '_line'] = i;

                log.debug({
                    title: 'seen[key]:',
                    details: seen[key]
                });
            }
            // }

            // 4. Tally balances for each line and set custrecord933 (only if not marked for removal)
            // Only tally balances if custrecord846 (Month) matches current month
            var sublistMonth = currentRecord.getSublistValue({
                sublistId: sublistId,
                fieldId: 'custrecord846',
                line: i
            });
            if (parseInt(sublistMonth) !== currentMonthValue) {
                log.debug({
                    title: 'Skip Tally',
                    details: 'Line: ' + i + ', sublistMonth: ' + sublistMonth + ' does not match currentMonthValue: ' + currentMonthValue
                });
                continue;
            }
            var balance = 0;
            var sumTotal = 0;
            for (var k = 0; k < fieldIdsToCheck.length; k++) {
                var fieldId = fieldIdsToCheck[k];
                var value = currentRecord.getSublistValue({
                    sublistId: sublistId,
                    fieldId: fieldId,
                    line: i
                });
                var numValue = Number(value) || 0;
                sumTotal += numValue;
                if (k < currentDay - 1) {
                    balance += numValue; // Add only up to currentDay - 1
                }
            }
            /* log.debug({
                title: 'Tally Balances',
                details: 'Line: ' + i + ', balance: ' + balance + ', sumTotal: ' + sumTotal
            }); */
            // You can use sumTotal as needed after the loop
            currentRecord.selectLine({
                sublistId: sublistId,
                line: i
            });
            currentRecord.setCurrentSublistValue({
                sublistId: sublistId,
                fieldId: 'custrecord933',
                value: balance
            });
            currentRecord.setCurrentSublistValue({
                sublistId: sublistId,
                fieldId: 'custrecord996',
                value: sumTotal
            });
            currentRecord.commitLine({
                sublistId: sublistId
            });
        }

        // Remove lines in reverse order
        for (var k = linesToRemove.length - 1; k >= 0; k--) {
            log.debug({
                title: 'Remove Line',
                details: 'Actually removing line: ' + linesToRemove[k]
            });
            currentRecord.removeLine({
                sublistId: sublistId,
                line: linesToRemove[k]
            });
        }

        log.debug({
            title: 'cleanDeduplicateAndTally',
            details: 'Completed cleanDeduplicateAndTally, removed lines: ' + JSON.stringify(linesToRemove)
        });
        lineInitVal = true; // Set lineInitVal to true after cleaning
        isFieldChangeScriptActive = true;
    }

    function lineInit(context) {
        if (context.sublistId === sublistId && lineInitVal && context.currentRecord.getCurrentSublistIndex({ sublistId: sublistId }) !== undefined) {
            var currentLine = context.currentRecord.getCurrentSublistIndex({ sublistId: sublistId });
            if (typeof currentLine === 'number' && currentLine >= 0)
                var lineIndex = currentLine;
            if (typeof lineIndex === 'number' && lineIndex >= 0) {
                log.debug({
                    title: 'lineInit',
                    details: 'Calling captureForecastDRSSnapshot for line ' + lineIndex
                });
                captureForecastDRSSnapshot(context.currentRecord, lineIndex, undefined, undefined, false);
            } else {
                log.debug({
                    title: 'lineInit',
                    details: 'Skipped captureForecastDRSSnapshot: Invalid line index (currentLine: ' + currentLine + ', getCurrentSublistIndex: ' + lineIndex + ')'
                });
            }
        }
    }

    // Capture snapshot of forecastDRS fields for the selected line
    function captureForecastDRSSnapshot(currentRecord, line, field, value, additional) {
        if (lineInitVal === false) return;
        var lineCount = currentRecord.getLineCount({ sublistId: sublistId });
        if (typeof line === 'number' && line >= 0 && line < lineCount) {
            if (!forecastDRSSnapshot[line]) {
                forecastDRSSnapshot[line] = {};
            }
            if (additional) {
                forecastDRSSnapshot[line][field] = value;
            } else {
                forecastDRS.forEach(function (fieldId) {
                    var fieldValue = currentRecord.getSublistValue({
                        sublistId: sublistId,
                        fieldId: fieldId,
                        line: line
                    });
                    forecastDRSSnapshot[line][fieldId] = fieldValue;
                });
                forecastDRSSnapshot[line]['custrecord995'] = currentRecord.getSublistValue({
                    sublistId: sublistId,
                    fieldId: 'custrecord995',
                    line: line
                });
            }
        } else {
            log.debug({
                title: 'captureForecastDRSSnapshot',
                details: 'Invalid line index: ' + line + ', lineCount: ' + lineCount
            });
        }
    }

    // Helper function to check if an item is active using lookupFields
    function isItemActive(itemId) {
        if (itemActiveCache.hasOwnProperty(itemId)) {
            return itemActiveCache[itemId];
        }

        try {
            var lookup = search.lookupFields({
                type: 'item',
                id: itemId,
                columns: ['isinactive']
            });
            itemActiveCache[itemId] = lookup.isinactive !== true && lookup.isinactive !== 'T';
            return itemActiveCache[itemId];
        } catch (e) {
            log.error('Error checking item active status', e.message);
            itemActiveCache[itemId] = false;
            return false;
        }
    }

    return {
        pageInit: pageInit,
        fieldChanged: fieldChanged,
        lineInit: lineInit
    };
});
