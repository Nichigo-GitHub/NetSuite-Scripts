
/**
 * @NApiVersion 2.1
 * @NScriptType ScheduledScript
 */
define(['N/search', 'N/runtime', 'N/log'], (search, runtime, log) => {

    const execute = (context) => {
        const currentScript = runtime.getCurrentScript();

        const maxRowsParam = 999;

        const maxRows = Math.max(
            1,
            parseInt(maxRowsParam, 10) || 200
        );

        const savedSearch = search.load({
            id: 'customsearch5716'
        });

        const columns = savedSearch.columns || [];

        log.audit({
            title: 'SAVED SEARCH DIAGNOSTIC START',
            details: JSON.stringify({
                searchId: 'customsearch5716',
                searchType: savedSearch.searchType,
                columnCount: columns.length,
                maxRows: maxRows
            })
        });

        // Log column definitions first.
        columns.forEach((col, i) => {
            log.audit({
                title: 'COLUMN DEFINITION ' + i,
                details: JSON.stringify({
                    name: col.name || null,
                    join: col.join || null,
                    summary: col.summary || null,
                    formula: col.formula || null,
                    label: col.label || null,
                    function: col.function || null,
                    sort: col.sort || null
                })
            });
        });

        let processed = 0;
        let errors = 0;

        const pagedData = savedSearch.runPaged({
            pageSize: 1000
        });

        log.audit({
            title: 'SEARCH RESULT COUNT',
            details: pagedData.count
        });

        for (let p = 0; p < pagedData.pageRanges.length; p++) {
            if (processed >= maxRows) {
                break;
            }

            const page = pagedData.fetch({
                index: pagedData.pageRanges[p].index
            });

            for (let r = 0; r < page.data.length; r++) {
                if (processed >= maxRows) {
                    break;
                }

                const result = page.data[r];
                const debugRow = {};

                columns.forEach((col, i) => {
                    const key = [
                        col.name || 'no_name',
                        col.join || 'no_join',
                        col.summary || 'no_summary',
                        col.label || ('col_' + i)
                    ].join(' | ');

                    let value = null;
                    let text = null;
                    let valueError = null;
                    let textError = null;

                    try {
                        value = result.getValue(col);
                    } catch (e) {
                        valueError = e.message;
                        errors++;
                    }

                    try {
                        text = result.getText(col);
                    } catch (e) {
                        textError = e.message;
                    }

                    debugRow[key] = {
                        value: value,
                        text: text,
                        valueError: valueError,
                        textError: textError
                    };
                });

                log.debug({
                    title: 'RESULT ROW ' + processed,
                    details: JSON.stringify(debugRow)
                });

                processed++;
            }
        }

        log.audit({
            title: 'SAVED SEARCH DIAGNOSTIC COMPLETE',
            details: JSON.stringify({
                searchId: 'customsearch5716',
                totalSearchResults: pagedData.count,
                rowsProcessed: processed,
                valueErrors: errors,
                remainingUsage: currentScript.getRemainingUsage()
            })
        });
    };

    return { execute };
});