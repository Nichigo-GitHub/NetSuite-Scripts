/**
 * @NApiVersion 2.1
 * @NScriptType ScheduledScript
 */
define(['N/record', 'N/log'], function(record, log) {

    function execute(context) {
        var transferId = 26687600;
        var targetItemId = '421632';

        try {
            var inventoryTransfer = record.load({
                type: record.Type.INVENTORY_TRANSFER,
                id: transferId,
                isDynamic: false
            });

            var lineCount = inventoryTransfer.getLineCount({
                sublistId: 'item'
            });

            var matchingLines = [];

            // Find matching item lines
            for (var i = 0; i < lineCount; i++) {
                var itemId = inventoryTransfer.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'item',
                    line: i
                });

                if (String(itemId) === targetItemId) {
                    matchingLines.push(i);
                }
            }

            if (matchingLines.length === 0) {
                log.audit({
                    title: 'Item Not Found',
                    details: 'Item ' + targetItemId +
                        ' was not found on Inventory Transfer ' + transferId
                });
                return;
            }

            if (matchingLines.length > 1) {
                throw new Error(
                    'Multiple matching lines found: ' +
                    JSON.stringify(matchingLines) +
                    '. No changes were made.'
                );
            }

            var lineToRemove = matchingLines[0];

            log.audit({
                title: 'Removing Item Line',
                details: 'Removing line ' + lineToRemove +
                    ', Item ID: ' + targetItemId
            });

            inventoryTransfer.removeLine({
                sublistId: 'item',
                line: lineToRemove
            });

            var savedId = inventoryTransfer.save({
                enableSourcing: false,
                ignoreMandatoryFields: false
            });

            log.audit({
                title: 'Inventory Transfer Updated',
                details: 'Successfully removed item ' + targetItemId +
                    ' from Inventory Transfer ' + savedId
            });

        } catch (e) {
            log.error({
                title: 'Inventory Transfer Update Failed',
                details: e
            });

            throw e;
        }
    }

    return {
        execute: execute
    };
});