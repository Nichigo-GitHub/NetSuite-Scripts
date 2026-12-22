/**
 * @NApiVersion 2.x
 * @NScriptType ClientScript
 *
 * Planning refactor:
 * - Collect required transaction data once.
 * - Calculate desired planning lines in memory.
 * - Reconcile only changed UI lines.
 * - Strictly separate IPD and non-IPD Sales Orders.
 * - Prevent empty sublist line commits.
 *
 * Validate this script in Sandbox before replacing
 * the existing deployment.
 */
define([
    'N/search',
    'N/log',
    'N/ui/dialog',
    'N/runtime'
], function (search, log, dialog, runtime) {

    'use strict';

    var SUBLIST = 'recmachcustrecord783';

    var CUSTOMER = 'custrecord782';
    var MONTH = 'custrecord837';
    var ADVANCE = 'custrecord838';
    var IPD = 'custrecord_ipd';
    var NAME = 'custrecorddrs_name';

    var ITEM = 'custrecord784';
    var DESCRIPTION = 'custrecord785';
    var SALES_ORDER = 'custrecord786';

    var CURRENT_DR = 'custrecord835';
    var PREVIOUS_DR = 'custrecord845';
    var LINE_NUMBER = 'custrecord1386';
    var REMAINING = 'custrecord1241';

    var LINE_CUSTOMER = 'custrecord836';
    var LINE_MONTH = 'custrecord846';
    var LINE_YEAR = 'custrecord856';

    var COMPONENTS = 'custrecord857';
    var BALANCE = 'custrecord933';
    var TOTAL_DRS = 'custrecord996';
    var FORECAST_TOTAL = 'custrecord995';
    var ITEM_REFERENCE = 'custrecord1016';

    var DAILY_FIELDS = [
        'custrecord788', 'custrecord789', 'custrecord790',
        'custrecord791', 'custrecord792', 'custrecord793',
        'custrecord794', 'custrecord795', 'custrecord796',
        'custrecord797', 'custrecord798', 'custrecord799',
        'custrecord800', 'custrecord801', 'custrecord802',
        'custrecord803', 'custrecord804', 'custrecord805',
        'custrecord806', 'custrecord807', 'custrecord808',
        'custrecord809', 'custrecord810', 'custrecord811',
        'custrecord812', 'custrecord813', 'custrecord814',
        'custrecord815', 'custrecord816', 'custrecord817',
        'custrecord818'
    ];

    var FORECAST_FIELDS = [
        'custrecord946', 'custrecord947', 'custrecord948',
        'custrecord949', 'custrecord950', 'custrecord951',
        'custrecord952', 'custrecord953', 'custrecord954',
        'custrecord955'
    ];

    var MONTH_NAMES = [
        'January', 'February', 'March', 'April',
        'May', 'June', 'July', 'August',
        'September', 'October', 'November', 'December'
    ];

    var IPD_PREFIX = 'SFLI-SO-NIPS-';
    var NON_IPD_PREFIX = 'SO-SFLI-';

    var TODAY = new Date();

    var state = {
        loading: false,
        previousCustomer: null,
        snapshots: {},
        components: {}
    };

    // --------------------------------------------------
    // GENERAL HELPERS
    // --------------------------------------------------

    function number(value) {
        return Number(value) || 0;
    }

    function findAll(searchObject) {
        var runner = searchObject.run();
        var start = 0;
        var page;
        var results = [];

        do {
            page = runner.getRange({
                start: start,
                end: start + 1000
            }) || [];

            results = results.concat(page);
            start += page.length;

        } while (page.length === 1000);

        return results;
    }

    function resultValue(result, name, join, summary, formula) {
        return result.getValue({
            name: name,
            join: join,
            summary: summary,
            formula: formula
        });
    }

    function resultText(result, name, join, summary) {
        return result.getText({
            name: name,
            join: join,
            summary: summary
        });
    }

    function isIPDRecord(record) {
        var value = record.getValue({
            fieldId: IPD
        });

        return value === true || value === 'T';
    }

    /**
     * Validates the Sales Order number against the
     * expected prefix for the selected DRS category.
     */
    function isExpectedSalesOrder(salesOrder, isIPD) {
        salesOrder = String(salesOrder || '');

        if (!salesOrder) {
            return false;
        }

        if (isIPD) {
            return salesOrder.indexOf(IPD_PREFIX) === 0;
        }

        return salesOrder.indexOf(NON_IPD_PREFIX) === 0;
    }

    function logSkippedLine(desired, customerId, isIPD) {
        log.audit({
            title: 'Planning Line Skipped - Invalid Sales Order Prefix',
            details: {
                customerId: customerId,
                itemId: desired.itemId,
                salesOrder: desired.salesOrder || '',
                isIPD: isIPD,
                expectedPrefix: isIPD ? IPD_PREFIX : NON_IPD_PREFIX
            }
        });
    }

    function isActive(result) {
        var inactive = resultValue(
            result,
            'isinactive',
            'item',
            search.Summary.GROUP
        );

        return inactive !== true && inactive !== 'T';
    }

    // --------------------------------------------------
    // ITEM COMPONENTS
    // --------------------------------------------------

    function getComponents(itemId) {

        if (state.components.hasOwnProperty(itemId)) {
            return state.components[itemId];
        }

        var components = [];

        findAll(search.create({
            type: 'item',
            filters: [
                ['internalid', 'is', itemId]
            ],
            columns: [
                search.createColumn({
                    name: 'memberitem'
                })
            ]
        })).forEach(function (row) {

            var component = row.getValue({
                name: 'memberitem'
            });

            if (component) {
                components.push(component);
            }
        });

        state.components[itemId] = components;

        return components;
    }

    // --------------------------------------------------
    // SALES ORDER SEARCH
    // --------------------------------------------------

    function salesOrderFilters(customerId, isIPD) {

        var filters = [
            search.createFilter({
                name: 'type',
                operator: search.Operator.ANYOF,
                values: ['SalesOrd']
            }),

            search.createFilter({
                name: 'status',
                operator: search.Operator.ANYOF,
                values: [
                    'SalesOrd:D',
                    'SalesOrd:E',
                    'SalesOrd:B'
                ]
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
                name: 'closed',
                operator: search.Operator.IS,
                values: ['F']
            }),

            search.createFilter({
                name: 'entity',
                operator: search.Operator.ANYOF,
                values: [customerId]
            })
        ];

        if (isIPD) {

            filters.push(
                search.createFilter({
                    name: 'customform',
                    operator: search.Operator.ANYOF,
                    values: ['647']
                })
            );

            // Only retrieve IPD Sales Orders.
            filters.push(
                search.createFilter({
                    name: 'tranid',
                    operator: search.Operator.STARTSWITH,
                    values: [IPD_PREFIX]
                })
            );

        } else {

            filters.push(
                search.createFilter({
                    name: 'custbody16',
                    operator: search.Operator.ANYOF,
                    values: ['2']
                })
            );

            filters.push(
                search.createFilter({
                    name: 'formulanumeric',
                    operator: search.Operator.NOTEQUALTO,
                    values: ['0'],
                    formula: '{quantity}-{quantityshiprecv}'
                })
            );

            // Only retrieve non-IPD Sales Orders.
            filters.push(
                search.createFilter({
                    name: 'tranid',
                    operator: search.Operator.STARTSWITH,
                    values: [NON_IPD_PREFIX]
                })
            );
        }

        return filters;
    }

    function loadSalesOrders(customerId, isIPD) {

        var rows = findAll(search.create({
            type: 'salesorder',

            filters: salesOrderFilters(customerId, isIPD),

            columns: [
                search.createColumn({
                    name: 'tranid',
                    summary: search.Summary.GROUP,
                    sort: search.Sort.ASC
                }),

                search.createColumn({
                    name: 'item',
                    summary: search.Summary.GROUP,
                    sort: search.Sort.ASC
                }),

                search.createColumn({
                    name: 'salesdescription',
                    join: 'item',
                    summary: search.Summary.GROUP
                }),

                search.createColumn({
                    name: 'formulanumeric',
                    summary: search.Summary.SUM,
                    formula: '{quantity}-{quantityshiprecv}'
                }),

                search.createColumn({
                    name: 'custcol47',
                    summary: search.Summary.GROUP
                }),

                search.createColumn({
                    name: 'line',
                    summary: search.Summary.GROUP
                }),

                search.createColumn({
                    name: 'isinactive',
                    join: 'item',
                    summary: search.Summary.GROUP
                })
            ]
        }));

        return rows.filter(isActive).map(function (row) {

            return {
                itemId: resultValue(
                    row,
                    'item',
                    null,
                    search.Summary.GROUP
                ),

                itemText: resultText(
                    row,
                    'item',
                    null,
                    search.Summary.GROUP
                ),

                description: resultValue(
                    row,
                    'salesdescription',
                    'item',
                    search.Summary.GROUP
                ),

                salesOrder: resultValue(
                    row,
                    'tranid',
                    null,
                    search.Summary.GROUP
                ),

                lineNumber: resultValue(
                    row,
                    'line',
                    null,
                    search.Summary.GROUP
                ),

                remaining: number(resultValue(
                    row,
                    'custcol47',
                    null,
                    search.Summary.GROUP
                )),

                openQuantity: number(resultValue(
                    row,
                    'formulanumeric',
                    null,
                    search.Summary.SUM,
                    '{quantity}-{quantityshiprecv}'
                ))
            };
        });
    }

    // --------------------------------------------------
    // ITEM FULFILLMENTS
    // --------------------------------------------------

    function loadFulfillments(customerId, isIPD) {

        var createdFromRule = isIPD
            ? ['custbody16', 'noneof', '2']
            : ['custbody16', 'anyof', '2'];

        var rows = findAll(search.create({
            type: 'itemfulfillment',

            filters: [
                ['type', 'anyof', 'ItemShip'],
                'AND',
                ['status', 'anyof', 'ItemShip:C'],
                'AND',
                ['shipping', 'is', 'F'],
                'AND',
                ['taxline', 'is', 'F'],
                'AND',
                ['accounttype', 'anyof', '@NONE@'],
                'AND',
                ['subsidiary', 'anyof', '14'],
                'AND',
                createdFromRule,
                'AND',
                ['trandate', 'within', 'thismonth'],
                'AND',
                ['mainname', 'anyof', customerId]
            ],

            columns: [
                search.createColumn({
                    name: 'item',
                    summary: search.Summary.GROUP
                }),

                search.createColumn({
                    name: 'salesdescription',
                    join: 'item',
                    summary: search.Summary.GROUP
                }),

                search.createColumn({
                    name: 'quantity',
                    summary: search.Summary.SUM
                }),

                search.createColumn({
                    name: 'createdfrom',
                    summary: search.Summary.GROUP
                }),

                search.createColumn({
                    name: 'isinactive',
                    join: 'item',
                    summary: search.Summary.GROUP
                })
            ]
        }));

        return rows.filter(isActive).map(function (row) {

            var createdFrom = resultText(
                row,
                'createdfrom',
                null,
                search.Summary.GROUP
            ) || '';

            return {
                itemId: resultValue(
                    row,
                    'item',
                    null,
                    search.Summary.GROUP
                ),

                itemText: resultText(
                    row,
                    'item',
                    null,
                    search.Summary.GROUP
                ),

                description: resultValue(
                    row,
                    'salesdescription',
                    'item',
                    search.Summary.GROUP
                ),

                salesOrder: createdFrom.indexOf('#') >= 0
                    ? createdFrom.split('#').pop()
                    : createdFrom,

                quantity: number(resultValue(
                    row,
                    'quantity',
                    null,
                    search.Summary.SUM
                ))
            };
        });
    }

    // --------------------------------------------------
    // PLANNING DATA CALCULATION
    // --------------------------------------------------

    function keyOf(line) {
        return [
            line.itemId,
            line.salesOrder || '',
            line.lineNumber || ''
        ].join('|');
    }

    function buildPlan(salesOrders, fulfillments, isIPD) {

        var byKey = {};
        var byItem = {};

        salesOrders.forEach(function (row) {

            var key = isIPD ? keyOf(row) : row.itemId;

            if (!byKey[key]) {

                byKey[key] = {
                    itemId: row.itemId,
                    itemText: row.itemText,
                    description: row.description,
                    salesOrder: row.salesOrder,
                    lineNumber: row.lineNumber,
                    remaining: 0,
                    currentDR: 0
                };
            }

            byKey[key].remaining += isIPD
                ? row.remaining
                : row.openQuantity;

            byItem[row.itemId] = byItem[row.itemId] || [];

            byItem[row.itemId].push(byKey[key]);
        });

        fulfillments.forEach(function (row) {

            var candidates = byItem[row.itemId] || [];

            var matched = candidates.filter(function (candidate) {
                return candidate.salesOrder === row.salesOrder;
            });

            var target = matched[0] || candidates[0];

            if (!target) {

                target = {
                    itemId: row.itemId,
                    itemText: row.itemText,
                    description: row.description,
                    salesOrder: row.salesOrder,
                    lineNumber: '',
                    remaining: 0,
                    currentDR: 0
                };

                byKey[keyOf(target)] = target;
                byItem[row.itemId] = [target];
            }

            target.currentDR += row.quantity;
        });

        return Object.keys(byKey).map(function (key) {
            return byKey[key];
        });
    }

    // --------------------------------------------------
    // EXISTING SUBLIST LINE HELPERS
    // --------------------------------------------------

    function readLine(record, line) {

        function value(fieldId) {
            return record.getSublistValue({
                sublistId: SUBLIST,
                fieldId: fieldId,
                line: line
            });
        }

        function text(fieldId) {
            return record.getSublistText({
                sublistId: SUBLIST,
                fieldId: fieldId,
                line: line
            });
        }

        return {
            line: line,
            itemId: value(ITEM),
            salesOrder: text(SALES_ORDER),
            lineNumber: value(LINE_NUMBER),
            currentDR: number(value(CURRENT_DR)),
            values: value
        };
    }

    function lineIndex(record) {

        var index = {};
        var count = record.getLineCount({
            sublistId: SUBLIST
        });

        for (var i = 0; i < count; i++) {

            var line = readLine(record, i);
            var key = keyOf(line);

            if (!index[key]) {
                index[key] = line;
            }

            // Normal DRS has one planning line per item,
            // regardless of Sales Order line.
            if (!index[line.itemId]) {
                index[line.itemId] = line;
            }
        }

        return index;
    }

    function setIfChanged(record, fieldId, value, existing) {

        if (
            String(existing === null || existing === undefined ? '' : existing) !==
            String(value === null || value === undefined ? '' : value)
        ) {

            record.setCurrentSublistValue({
                sublistId: SUBLIST,
                fieldId: fieldId,
                value: value
            });
        }
    }

    // --------------------------------------------------
    // DEFAULT PLANNING VALUES
    // --------------------------------------------------

    function zeroValues() {

        var values = {};

        DAILY_FIELDS.concat(FORECAST_FIELDS).forEach(function (fieldId) {
            values[fieldId] = 0;
        });

        values[BALANCE] = 0;
        values[TOTAL_DRS] = 0;
        values[FORECAST_TOTAL] = 0;

        return values;
    }

    // --------------------------------------------------
    // WRITE PLANNING LINE
    // --------------------------------------------------

    function writePlanLine(
        record,
        desired,
        existing,
        customerId,
        month,
        year,
        isNew,
        isIPD
    ) {

        // Validate before selecting or creating a sublist line.
        // This prevents committing an empty line.
        if (!isExpectedSalesOrder(desired.salesOrder, isIPD)) {

            logSkippedLine(desired, customerId, isIPD);

            return false;
        }

        if (isNew) {

            record.selectNewLine({
                sublistId: SUBLIST
            });

        } else {

            record.selectLine({
                sublistId: SUBLIST,
                line: existing.line
            });
        }

        var values = {

            'custrecord1016': desired.itemId,
            'custrecord784': desired.itemId,
            'custrecord785': desired.description || '',
            'custrecord1386': desired.lineNumber || '',
            'custrecord1241': desired.remaining,
            'custrecord835': desired.currentDR,
            'custrecord845': isNew ? 0 : existing.currentDR,
            'custrecord836': customerId,
            'custrecord846': month,
            'custrecord856': year,
            'custrecord857': getComponents(desired.itemId)
        };

        if (isNew) {

            var defaults = zeroValues();

            Object.keys(defaults).forEach(function (fieldId) {
                values[fieldId] = defaults[fieldId];
            });

            // Set the Sales Order first.
            record.setCurrentSublistText({
                sublistId: SUBLIST,
                fieldId: SALES_ORDER,
                text: desired.salesOrder
            });

            Object.keys(values).forEach(function (fieldId) {

                record.setCurrentSublistValue({
                    sublistId: SUBLIST,
                    fieldId: fieldId,
                    value: values[fieldId]
                });
            });

        } else {

            if (existing.salesOrder !== desired.salesOrder) {

                record.setCurrentSublistText({
                    sublistId: SUBLIST,
                    fieldId: SALES_ORDER,
                    text: desired.salesOrder
                });
            }

            Object.keys(values).forEach(function (fieldId) {

                setIfChanged(
                    record,
                    fieldId,
                    values[fieldId],
                    existing.values(fieldId)
                );
            });
        }

        // Commit only after the line has been populated.
        record.commitLine({
            sublistId: SUBLIST
        });

        return true;
    }

    // --------------------------------------------------
    // MANUAL PLANNING DATA CHECK
    // --------------------------------------------------

    function hasManualPlanningData(line) {

        var total = 0;

        DAILY_FIELDS.concat(FORECAST_FIELDS).forEach(function (fieldId) {
            total += number(line.values(fieldId));
        });

        return total !== 0;
    }

    // --------------------------------------------------
    // RECONCILE EXISTING AND DESIRED LINES
    // --------------------------------------------------

    function reconcile(record, plan, customerId, month, year, isIPD) {

        var index = lineIndex(record);
        var wanted = {};

        plan.forEach(function (desired) {

            // Ignore invalid Sales Order prefixes before marking
            // a line as wanted.
            if (!isExpectedSalesOrder(desired.salesOrder, isIPD)) {

                logSkippedLine(desired, customerId, isIPD);

                return;
            }

            var key = isIPD ? keyOf(desired) : desired.itemId;

            wanted[key] = true;

            writePlanLine(
                record,
                desired,
                index[key],
                customerId,
                month,
                year,
                !index[key],
                isIPD
            );
        });

        // Identify stale lines using a Set to prevent duplicate indexes.
        var stale = new Set();

        var count = record.getLineCount({
            sublistId: SUBLIST
        });

        for (var i = 0; i < count; i++) {

            var line = readLine(record, i);

            var key = isIPD ? keyOf(line) : line.itemId;

            var salesOrder = String(line.salesOrder || '');

            var wrongCategory =
                (!isIPD && salesOrder.indexOf(IPD_PREFIX) === 0) ||
                (isIPD && salesOrder.indexOf(NON_IPD_PREFIX) === 0);

            var notWanted = !wanted[key] && !hasManualPlanningData(line);

            if (notWanted || wrongCategory) {
                stale.add(i);
            }
        }

        // Remove from highest index to lowest to avoid
        // shifting the remaining line indexes.
        Array.from(stale).sort(function (a, b) {
            return b - a;
        }).forEach(function (line) {

            record.removeLine({
                sublistId: SUBLIST,
                line: line,
                ignoreRecalc: true
            });
        });
    }

    // --------------------------------------------------
    // TOTALS
    // --------------------------------------------------

    function recalculateTotals(record) {

        var count = record.getLineCount({
            sublistId: SUBLIST
        });

        for (var i = 0; i < count; i++) {

            var total = 0;
            var balance = 0;

            for (var day = 0; day < DAILY_FIELDS.length; day++) {

                var amount = number(record.getSublistValue({
                    sublistId: SUBLIST,
                    fieldId: DAILY_FIELDS[day],
                    line: i
                }));

                total += amount;

                if (day < TODAY.getDate() - 1) {
                    balance += amount;
                }
            }

            var storedTotal = number(record.getSublistValue({
                sublistId: SUBLIST,
                fieldId: TOTAL_DRS,
                line: i
            }));

            var storedBalance = number(record.getSublistValue({
                sublistId: SUBLIST,
                fieldId: BALANCE,
                line: i
            }));

            if (storedTotal !== total || storedBalance !== balance) {

                record.selectLine({
                    sublistId: SUBLIST,
                    line: i
                });

                setIfChanged(
                    record,
                    TOTAL_DRS,
                    total,
                    storedTotal
                );

                setIfChanged(
                    record,
                    BALANCE,
                    balance,
                    storedBalance
                );

                record.commitLine({
                    sublistId: SUBLIST
                });
            }
        }
    }

    // --------------------------------------------------
    // DISABLE READ-ONLY FIELDS
    // --------------------------------------------------

    function disableReadOnlyFields(record) {

        var fields = [
            ITEM,
            DESCRIPTION,
            CURRENT_DR,
            PREVIOUS_DR,
            LINE_CUSTOMER,
            LINE_MONTH,
            LINE_YEAR,
            COMPONENTS,
            BALANCE,
            TOTAL_DRS,
            FORECAST_TOTAL
        ];

        var count = record.getLineCount({
            sublistId: SUBLIST
        });

        fields.forEach(function (fieldId) {

            for (var i = 0; i < count; i++) {

                var field = record.getSublistField({
                    sublistId: SUBLIST,
                    fieldId: fieldId,
                    line: i
                });

                if (field) {
                    field.isDisabled = true;
                }
            }
        });
    }

    // --------------------------------------------------
    // LOAD PLANNING DATA
    // --------------------------------------------------

    function loadPlanningData(record) {

        if (state.loading) {
            return;
        }

        var customerId = record.getValue({
            fieldId: CUSTOMER
        });

        if (!customerId) {
            return;
        }

        state.loading = true;

        try {

            var isIPD = isIPDRecord(record);

            var month = number(record.getValue({
                fieldId: MONTH
            }));

            var year = TODAY.getFullYear() +
                (record.getValue({ fieldId: ADVANCE }) == 1 && month === 1 ? 1 : 0);

            var salesOrders = loadSalesOrders(customerId, isIPD);

            var fulfillments = record.getValue({
                fieldId: ADVANCE
            }) == 1
                ? []
                : loadFulfillments(customerId, isIPD);

            var plan = buildPlan(
                salesOrders,
                fulfillments,
                isIPD
            );

            log.audit({
                title: 'DRS Planning Data Loaded',
                details: {
                    customerId: customerId,
                    isIPD: isIPD,
                    salesOrderCount: salesOrders.length,
                    fulfillmentCount: fulfillments.length,
                    planningLineCount: plan.length
                }
            });

            reconcile(
                record,
                plan,
                customerId,
                month,
                year,
                isIPD
            );

            recalculateTotals(record);

            disableReadOnlyFields(record);

        } catch (error) {

            log.error({
                title: 'Unable to Refresh SO DRS Planning',
                details: error
            });

            throw error;

        } finally {

            state.loading = false;
        }
    }

    // --------------------------------------------------
    // DUPLICATE DRS NAME CHECK
    // --------------------------------------------------

    function duplicateNameExists(name) {

        return findAll(search.create({

            type: 'customrecord1874',

            filters: [
                ['custrecorddrs_name', 'is', name]
            ],

            columns: [
                'internalid'
            ]

        })).length > 0;
    }

    // --------------------------------------------------
    // GENERATE DRS NAME
    // --------------------------------------------------

    function setDRSName(record) {

        var customerText = record.getText({
            fieldId: CUSTOMER
        });

        var month = number(record.getValue({
            fieldId: MONTH
        }));

        if (!customerText || !month || month < 1 || month > 12) {
            return '';
        }

        var isIPD = isIPDRecord(record);

        var year = TODAY.getFullYear() +
            (record.getValue({ fieldId: ADVANCE }) == 1 && month === 1 ? 1 : 0);

        var name = customerText +
            (isIPD ? ' IPD DRS [ ' : ' DRS [ ') +
            MONTH_NAMES[month - 1] +
            ' ' +
            year +
            ' ]';

        record.setValue({
            fieldId: NAME,
            value: name
        });

        return name;
    }

    // --------------------------------------------------
    // FORECAST CALCULATIONS
    // --------------------------------------------------

    function refreshForecastFromDailyValues(record) {

        var totalForecast = 0;
        var totalDRS = 0;

        for (var bucket = 0; bucket < FORECAST_FIELDS.length; bucket++) {

            var start = bucket * 3;

            var end = bucket === FORECAST_FIELDS.length - 1
                ? DAILY_FIELDS.length
                : start + 3;

            var allocation = 0;

            for (var i = start; i < end; i++) {

                allocation += number(record.getCurrentSublistValue({
                    sublistId: SUBLIST,
                    fieldId: DAILY_FIELDS[i]
                }));
            }

            var baseline = number(state.snapshots[FORECAST_FIELDS[bucket]]);

            var value = Math.max(baseline - allocation, 0);

            record.setCurrentSublistValue({
                sublistId: SUBLIST,
                fieldId: FORECAST_FIELDS[bucket],
                value: value
            });

            totalForecast += value;
            totalDRS += allocation;
        }

        record.setCurrentSublistValue({
            sublistId: SUBLIST,
            fieldId: FORECAST_TOTAL,
            value: totalForecast
        });

        record.setCurrentSublistValue({
            sublistId: SUBLIST,
            fieldId: TOTAL_DRS,
            value: totalDRS
        });
    }

    function captureForecastSnapshot(record) {

        state.snapshots = {};

        FORECAST_FIELDS.forEach(function (fieldId) {

            state.snapshots[fieldId] = number(
                record.getCurrentSublistValue({
                    sublistId: SUBLIST,
                    fieldId: fieldId
                })
            );
        });
    }

    // --------------------------------------------------
    // PAGE INIT
    // --------------------------------------------------

    function pageInit(context) {

        var record = context.currentRecord;

        var user = runtime.getCurrentUser();

        if (user.role == 1204 || user.id == 10006) {

            record.setValue({
                fieldId: IPD,
                value: true
            });
        }

        record.getField({
            fieldId: NAME
        }).isDisabled = true;

        record.getField({
            fieldId: 'custrecord781'
        }).isDisabled = true;

        if (context.mode === 'edit' && record.getValue({
            fieldId: CUSTOMER
        })) {

            loadPlanningData(record);
        }
    }

    // --------------------------------------------------
    // FIELD CHANGED
    // --------------------------------------------------

    function fieldChanged(context) {

        if (state.loading) {
            return;
        }

        var record = context.currentRecord;

        // Customer changed.
        if (context.fieldId === CUSTOMER) {

            var name = setDRSName(record);

            if (name && duplicateNameExists(name)) {

                dialog.alert({
                    title: 'Duplicate DRS Name',
                    message: 'SO DRS with the name "' + name + '" already exists.'
                });

                record.setValue({
                    fieldId: CUSTOMER,
                    value: ''
                });

                return;
            }

            if (record.getValue({
                fieldId: CUSTOMER
            }) !== state.previousCustomer) {

                state.previousCustomer = record.getValue({
                    fieldId: CUSTOMER
                });

                loadPlanningData(record);
            }

            return;
        }

        // IPD checkbox changed.
        if (context.fieldId === IPD) {

            setDRSName(record);

            loadPlanningData(record);

            return;
        }

        // Month or advance setting changed.
        if (context.fieldId === MONTH || context.fieldId === ADVANCE) {

            setDRSName(record);

            loadPlanningData(record);

            return;
        }

        // Daily planning fields changed.
        if (DAILY_FIELDS.indexOf(context.fieldId) >= 0) {

            refreshForecastFromDailyValues(record);

            return;
        }

        // Forecast fields changed.
        if (FORECAST_FIELDS.indexOf(context.fieldId) >= 0) {

            var total = 0;

            FORECAST_FIELDS.forEach(function (fieldId) {

                total += number(record.getCurrentSublistValue({
                    sublistId: SUBLIST,
                    fieldId: fieldId
                }));
            });

            record.setCurrentSublistValue({
                sublistId: SUBLIST,
                fieldId: FORECAST_TOTAL,
                value: total
            });

            captureForecastSnapshot(record);
        }
    }

    // --------------------------------------------------
    // LINE INIT
    // --------------------------------------------------

    function lineInit(context) {

        if (context.sublistId === SUBLIST) {

            captureForecastSnapshot(context.currentRecord);
        }
    }

    // --------------------------------------------------
    // EXPORT
    // --------------------------------------------------

    return {
        pageInit: pageInit,
        fieldChanged: fieldChanged,
        lineInit: lineInit
    };

});