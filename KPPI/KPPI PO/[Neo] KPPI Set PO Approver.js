
/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */
define(['N/record', 'N/log'], (record, log) => {

    const afterSubmit = (context) => {
        // Only run when creating a new Purchase Order.
        /* if (context.type !== context.UserEventType.CREATE) {
            return;
        } */

        const newRecord = context.newRecord;
        const recordId = newRecord.id;

        try {
            const po = record.load({
                type: record.Type.PURCHASE_ORDER,
                id: recordId,
                isDynamic: false
            });

            // Set the initial field value after saving.
            po.setValue({
                fieldId: 'custbody44',
                value: 23
            });

            var tranid = po.getValue({
                fieldId: 'tranid'
            });

            var typeOfPurchase = po.getValue({
                fieldId: 'custbody386'
            });

            if (tranid.includes('M0') || tranid.includes('C0')) {
                if (typeOfPurchase === '1' || typeOfPurchase === 1) {
                    po.setValue({
                        fieldId: 'custbody3',
                        value: 53084
                    });
                    
                    po.setValue({
                        fieldId: 'custbody45',
                        value: 25
                    });
                } else {
                    po.setValue({
                        fieldId: 'custbody3',
                        value: 33035
                    });

                    po.setValue({
                        fieldId: 'custbody45',
                        value: 24
                    });
                }
            } else if (tranid.includes('L0')) {
                if (typeOfPurchase === '1' || typeOfPurchase === 1) {
                    po.setValue({
                        fieldId: 'custbody3',
                        value: 53119
                    });

                    po.setValue({
                        fieldId: 'custbody45',
                        value: 25
                    });
                } else {
                    po.setValue({
                        fieldId: 'custbody3',
                        value: 33035
                    });

                    po.setValue({
                        fieldId: 'custbody45',
                        value: 24
                    });
                }
            }

            po.save({
                enableSourcing: true,
                ignoreMandatoryFields: false
            });

        } catch (e) {
            log.error({
                title: 'Purchase Order afterSubmit Error',
                details: e
            });

            throw e;
        }
    };

    return { afterSubmit };
});