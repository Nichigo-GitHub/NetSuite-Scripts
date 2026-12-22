
/**
 * @NApiVersion 2.1
 * @NScriptType ClientScript
 */
define(['N/currentRecord', 'N/search'], (currentRecord, search) => {

    const SOURCE_FIELD = 'custbody23';
    const TARGET_FIELD = 'custbody563';

    function fieldChanged(context) {
        if (context.fieldId !== SOURCE_FIELD) {
            return;
        }

        const rec = currentRecord.get();

        const workOrderNumber = rec.getValue({
            fieldId: SOURCE_FIELD
        });

        if (!workOrderNumber) {
            rec.setValue({
                fieldId: TARGET_FIELD,
                value: ''
            });
            return;
        }

        try {
            const workOrderSearch = search.create({
                type: search.Type.TRANSACTION,
                filters: [
                    ['type', search.Operator.ANYOF, 'WorkOrd'],
                    'AND',
                    ['tranid', search.Operator.IS, String(workOrderNumber).trim()]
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

            if (results.length > 0) {
                const workOrderId = results[0].getValue({
                    name: 'internalid'
                });

                rec.setValue({
                    fieldId: TARGET_FIELD,
                    value: Number(workOrderId)
                });

                console.log('Work Order Found', {
                    tranid: workOrderNumber,
                    internalId: workOrderId
                });

            } else {
                rec.setValue({
                    fieldId: TARGET_FIELD,
                    value: ''
                });

                console.log('No matching Work Order found:', workOrderNumber);
            }

        } catch (e) {
            console.error('Work Order Search Error', e);
        }
    }

    return {
        fieldChanged: fieldChanged
    };

});