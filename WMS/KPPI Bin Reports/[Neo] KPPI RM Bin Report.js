/**
 * @NApiVersion 2.x
 * @NScriptType Restlet
 */
define(['N/search'], function (search) {

    function post(context) {
        try {
            var results = [];
            var savedSearch = search.load({
                id: 'customsearch5360'
            });
            var pagedData = savedSearch.runPaged({
                pageSize: 1000
            });

            var pageIndex = Number(context.pageIndex || 0);

            if (pageIndex >= pagedData.pageRanges.length) {
                return {
                    results: [],
                    pageIndex: pageIndex,
                    totalPages: pagedData.pageRanges.length
                };
            }

            var page = pagedData.fetch({
                index: pageIndex
            });

            var columns = savedSearch.columns;

            page.data.forEach(function (result) {
                results.push({
                    bin: result.getText(columns[0]),
                    upc: result.getValue(columns[1]),
                    item: result.getValue(columns[2]),
                    desc: result.getValue(columns[3]),
                    qty: result.getValue(columns[4]),
                    drNum: result.getValue(columns[5]),
                    supplier: result.getValue(columns[6]),
                    age: result.getValue(columns[7]),
                    customer: result.getText(columns[8])
                });
            });

            log.debug('Results', results);

            return {
                results: results,
                pageIndex: pageIndex,
                totalPages: pagedData.pageRanges.length
            };

        } catch (e) {
            log.error('RESTLET ERROR', e);

            return {
                error: e.message
            };
        }
    }

    return {
        post: post
    };
});