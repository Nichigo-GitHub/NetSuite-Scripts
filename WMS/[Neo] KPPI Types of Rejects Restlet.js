/**
 * @NApiVersion 2.x
 * @NScriptType Restlet
 * @NModuleScope Public
 */
define(['N/search', 'N/record', 'N/error'],
    function (search, record, error) {
        var REJECT_TYPE_SEARCH_ID = 'customsearch_types_of_rejects';

        // GET
        function doGet(request) {
            try {
                var action = request && request.action;

                if (action === 'GET_REJECT_TYPES')
                    return getRejectTypes();

                return {
                    success: false,
                    error: 'Invalid or missing action.',
                    validActions: [
                        'GET_REJECT_TYPES'
                    ]
                };

            } catch (e) {
                return {
                    success: false,
                    error: e.name || 'ERROR',
                    message: e.message || String(e)
                };
            }
        }

        /*
         * ============================================================
         * POST
         *
         * Expected body:
         *
         * {
         *     "action": "SUBMIT_REJECTS",
         *     "transferId": "123",
         *     "items": [
         *         {
         *             "itemId": "456",
         *             "quantity": 100,
         *             "rejects": [
         *                 {
         *                     "rejectTypeId": "1",
         *                     "rejectType": "Damaged Material",
         *                     "quantity": 10
         *                 }
         *             ]
         *         }
         *     ]
         * }
         * ============================================================
         */
        function doPost(request) {
            try {
                var data = request || {};

                // Depending on how the Mobile Action sends the
                // request, the body may arrive as a JSON string.
                if (typeof data === 'string')
                    data = JSON.parse(data);

                var action = data.action;

                if (action === 'GET_REJECT_TYPES')
                    return getRejectTypes();

                if (action === 'SUBMIT_REJECTS')
                    return submitRejects(data);

                return {
                    success: false,
                    error: 'Invalid or missing action.',
                    validActions: [
                        'GET_REJECT_TYPES',
                        'SUBMIT_REJECTS'
                    ]
                };
            } catch (e) {
                return {
                    success: false,
                    error: e.name || 'ERROR',
                    message: e.message || String(e)
                };
            }
        }

        /*
         * ============================================================
         * GET REJECT TYPES
         *
         * Returns:
         *
         * {
         *     "success": true,
         *     "rejectTypes": [
         *         {
         *             "id": "1",
         *             "name": "Damaged Material"
         *         }
         *     ]
         * }
         * ============================================================
         */
        function getRejectTypes() {
            var rejectTypes = [];
            var rejectSearch = search.load({
                id: REJECT_TYPE_SEARCH_ID
            });

            rejectSearch.run().each(function (result) {
                var id = result.id;
                var name = result.getValue({
                    name: 'name'
                });

                rejectTypes.push({
                    id: String(id),
                    name: String(name || '')
                });

                return true;
            });

            return {
                success: true,
                rejectTypes: rejectTypes,
                count: rejectTypes.length
            };
        }

        // SUBMIT REJECTS
        function submitRejects(data) {
            if (!data) {
                throw error.create({
                    name: 'MISSING_REQUEST',
                    message: 'Request body is required.'
                });
            }

            var transferId = data.transferId;
            var items = data.items;

            if (!transferId) {
                throw error.create({
                    name: 'MISSING_TRANSFER_ID',
                    message: 'transferId is required.'
                });
            }

            if (!items || !Array.isArray(items)) {
                throw error.create({
                    name: 'MISSING_ITEMS',
                    message: 'items must be an array.'
                });
            }

            /*
             * Validate every item/reject combination.
             */
            for (var i = 0; i < items.length; i++) {
                var item = items[i];

                if (!item.itemId) {
                    throw error.create({
                        name: 'MISSING_ITEM_ID',
                        message: 'itemId is required for item index ' + i
                    });
                }

                if (!item.rejects || !Array.isArray(item.rejects)) {
                    throw error.create({
                        name: 'MISSING_REJECTS',
                        message: 'rejects must be an array for item ' + item.itemId
                    });
                }

                for (var j = 0; j < item.rejects.length; j++) {
                    var reject = item.rejects[j];

                    if (!reject.rejectTypeId) {
                        throw error.create({
                            name: 'MISSING_REJECT_TYPE',
                            message:
                                'rejectTypeId is required for item ' +
                                item.itemId +
                                ', reject index ' +
                                j
                        });
                    }

                    if (reject.quantity === undefined || reject.quantity === null || Number(reject.quantity) <= 0) {
                        throw error.create({
                            name: 'INVALID_REJECT_QUANTITY',
                            message:
                                'Reject quantity must be greater than zero for ' +
                                'reject type ' +
                                reject.rejectTypeId
                        });
                    }
                }
            }

            /*
             * ========================================================
             * TODO:
             *
             * This is where we integrate with your existing
             * Inventory Transfer creation/update process.
             *
             * For now we return the validated payload so we can
             * verify the Mobile -> RESTlet communication first.
             * ========================================================
             */

            return {
                success: true,
                message: 'Reject data validated successfully.',
                transferId: String(transferId),
                items: items
            };
        }

        return {
            get: doGet,
            post: doPost
        };
    });