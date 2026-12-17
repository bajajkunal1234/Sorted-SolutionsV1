import { supabase } from '@/lib/supabase'
import { NextResponse } from 'next/server'
import { logInteractionServer } from '@/lib/log-interaction-server'
import { fireNotification } from '@/lib/fire-notification'
import { getNextVoucherNumber } from '@/lib/voucherNumberService'

// Map transaction types to Supabase tables
const tableMap = {
    'sales': 'sales_invoices',
    'purchase': 'purchase_invoices',
    'quotation': 'quotations',
    'receipt': 'receipt_vouchers',
    'payment': 'payment_vouchers'
};

const isUUID = (val) => val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

/**
 * Syncs double-entry journal logs for a finalized transaction.
 * If status is 'draft' or 'cancelled', no journal is created (or existing is deleted).
 */
async function syncJournalEntry(type, txData) {
    try {
        if (!['sales', 'purchase', 'receipt', 'payment'].includes(type) || !txData.account_id) return;
        
        // Always delete any existing journals for this transaction to allow clean replacement/reversal
        await supabase.from('journal_entries').delete().eq('reference_id', txData.id);

        if (txData.status === 'draft' || txData.status === 'cancelled') return;

        const { data: accounts } = await supabase.from('accounts').select('id, name, under');
        const findAcc = (condition) => accounts?.find(condition) || null;

        const salesAcc = findAcc(a => (a.under?.toLowerCase().includes('income') || a.under?.toLowerCase().includes('sales')) && a.name?.toLowerCase().includes('sales'));
        const purchAcc = findAcc(a => (a.under?.toLowerCase().includes('expense') || a.under?.toLowerCase().includes('purchase')) && a.name?.toLowerCase().includes('purchase'));
        
        // Universal tax ledger resolution
        const cgstAcc = findAcc(a => a.under?.toLowerCase().includes('duties') && a.name?.toUpperCase().trim() === 'CGST') || findAcc(a => a.under?.toLowerCase().includes('duties') && a.name?.toUpperCase().includes('CGST'));
        const sgstAcc = findAcc(a => a.under?.toLowerCase().includes('duties') && a.name?.toUpperCase().trim() === 'SGST') || findAcc(a => a.under?.toLowerCase().includes('duties') && a.name?.toUpperCase().includes('SGST'));
        const igstAcc = findAcc(a => a.under?.toLowerCase().includes('duties') && a.name?.toUpperCase().trim() === 'IGST') || findAcc(a => a.under?.toLowerCase().includes('duties') && a.name?.toUpperCase().includes('IGST'));

        const bankAcc = findAcc(a => a.under?.toLowerCase().includes('bank')) || findAcc(a => a.under?.toLowerCase().includes('cash'));
        const cashAcc = findAcc(a => a.under?.toLowerCase().includes('cash'));

        let lines = [];
        const amt = (val) => parseFloat(val) || 0;

        if (type === 'sales') {
            const total = amt(txData.total_amount);
            const cgst = amt(txData.cgst);
            const sgst = amt(txData.sgst);
            const igst = amt(txData.igst);
            const postedCgst = cgst > 0 && cgstAcc ? cgst : 0;
            const postedSgst = sgst > 0 && sgstAcc ? sgst : 0;
            const postedIgst = igst > 0 && igstAcc ? igst : 0;
            const base = total - postedCgst - postedSgst - postedIgst;

            lines.push({ account_id: txData.account_id, debit: total, credit: 0 });
            if (salesAcc) lines.push({ account_id: salesAcc.id, debit: 0, credit: base });
            if (postedCgst > 0) lines.push({ account_id: cgstAcc.id, debit: 0, credit: postedCgst });
            if (postedSgst > 0) lines.push({ account_id: sgstAcc.id, debit: 0, credit: postedSgst });
            if (postedIgst > 0) lines.push({ account_id: igstAcc.id, debit: 0, credit: postedIgst });
        } else if (type === 'purchase') {
            const total = amt(txData.total_amount);
            const cgst = amt(txData.cgst);
            const sgst = amt(txData.sgst);
            const igst = amt(txData.igst);
            const postedCgst = cgst > 0 && cgstAcc ? cgst : 0;
            const postedSgst = sgst > 0 && sgstAcc ? sgst : 0;
            const postedIgst = igst > 0 && igstAcc ? igst : 0;
            const base = total - postedCgst - postedSgst - postedIgst;

            let debitAcc = purchAcc;
            if (txData.category) {
                if (isUUID(txData.category)) {
                    const catAcc = findAcc(a => a.id === txData.category);
                    if (catAcc) debitAcc = catAcc;
                } else {
                    const catAcc = findAcc(a => a.name?.toLowerCase().includes(txData.category.toLowerCase()) && (a.under?.toLowerCase().includes('expense') || a.under?.toLowerCase().includes('indirect')));
                    if (catAcc) debitAcc = catAcc;
                }
            }

            let creditAccountId = txData.account_id;
            if (txData.paid_by === 'technician' && txData.po_reference) {
                const { data: tech } = await supabase.from('technicians').select('ledger_id').eq('id', txData.po_reference).maybeSingle();
                if (tech && tech.ledger_id) {
                    creditAccountId = tech.ledger_id;
                }
            }

            if (debitAcc) lines.push({ account_id: debitAcc.id, debit: base, credit: 0 });
            if (postedCgst > 0) lines.push({ account_id: cgstAcc.id, debit: postedCgst, credit: 0 });
            if (postedSgst > 0) lines.push({ account_id: sgstAcc.id, debit: postedSgst, credit: 0 });
            if (postedIgst > 0) lines.push({ account_id: igstAcc.id, debit: postedIgst, credit: 0 });
            if (creditAccountId) lines.push({ account_id: creditAccountId, debit: 0, credit: total });
        } else if (type === 'receipt') {
            const total = amt(txData.amount);
            const explicitAcc = txData.payment_account_id ? { id: txData.payment_account_id } : null;
            const mode = (txData.payment_mode || '').toLowerCase();
            const isCash = mode === 'cash';
            const recAcc = explicitAcc || (isCash ? cashAcc : bankAcc);
            if (recAcc) lines.push({ account_id: recAcc.id, debit: total, credit: 0 });
            lines.push({ account_id: txData.account_id, debit: 0, credit: total });
        } else if (type === 'payment') {
            const total = amt(txData.amount);
            const explicitAcc = txData.payment_account_id ? { id: txData.payment_account_id } : null;
            const mode = (txData.payment_mode || '').toLowerCase();
            const isCash = mode === 'cash';
            const payAcc = explicitAcc || (isCash ? cashAcc : bankAcc);
            lines.push({ account_id: txData.account_id, debit: total, credit: 0 });
            if (payAcc) lines.push({ account_id: payAcc.id, debit: 0, credit: total });
        }

        const totalD = lines.reduce((s, l) => s + l.debit, 0);
        const totalC = lines.reduce((s, l) => s + l.credit, 0);

        // If completely balanced, persist to DB
        if (Math.abs(totalD - totalC) < 0.01 && totalD > 0 && lines.every(l => !!l.account_id)) {
            const yy = new Date().getFullYear().toString().slice(-2);
            const { data: latestJEs } = await supabase
                .from('journal_entries')
                .select('entry_number')
                .like('entry_number', `JV-${yy}-%`)
                .order('entry_number', { ascending: false })
                .limit(1);

            let nextSeq = 1;
            if (latestJEs && latestJEs.length > 0) {
                const lastPart = latestJEs[0].entry_number?.split('-')?.[2];
                const parsedSeq = parseInt(lastPart, 10);
                if (!isNaN(parsedSeq)) nextSeq = parsedSeq + 1;
            }
            const entry_number = `JV-${yy}-${String(nextSeq).padStart(4, '0')}`;
            
            const noteText = txData.narration || txData.notes || `${type === 'receipt' ? 'Receipt Voucher' : type === 'payment' ? 'Payment Voucher' : `${type.toUpperCase()} Invoice`}`;
            const { data: jeData, error } = await supabase.from('journal_entries').insert([{
                entry_number, date: txData.date, reference_type: `${type}_invoice`, reference_id: txData.id, notes: noteText
            }]).select().single();

            if (jeData && !error) {
                const finalLines = lines.filter(l => l.debit > 0 || l.credit > 0).map(l => ({ ...l, journal_entry_id: jeData.id }));
                await supabase.from('journal_entry_lines').insert(finalLines);
            }
        }
    } catch (jeErr) {
        console.error('[syncJournalEntry failed safely]:', jeErr);
    }
}


// Interaction type maps
const createdInteractionMap = {
    sales: { type: 'sales-invoice-created', category: 'sales', label: 'Sales Invoice' },
    purchase: { type: 'purchase-invoice-created', category: 'sales', label: 'Purchase Invoice' },
    quotation: { type: 'quotation-sent', category: 'sales', label: 'Quotation' },
    receipt: { type: 'receipt-voucher-created', category: 'sales', label: 'Receipt Voucher' },
    payment: { type: 'payment-voucher-created', category: 'sales', label: 'Payment Voucher' },
};

const editedInteractionMap = {
    sales: { type: 'sales-invoice-edited', category: 'sales', label: 'Sales Invoice' },
    purchase: { type: 'purchase-invoice-edited', category: 'sales', label: 'Purchase Invoice' },
    quotation: { type: 'quotation-edited', category: 'sales', label: 'Quotation' },
    receipt: { type: 'receipt-voucher-edited', category: 'sales', label: 'Receipt Voucher' },
    payment: { type: 'payment-voucher-edited', category: 'sales', label: 'Payment Voucher' },
};

async function fetchAllRows(queryBuilder, limit = null) {
    if (limit) {
        const { data, error } = await queryBuilder.limit(limit);
        if (error) throw error;
        return data || [];
    }

    const CHUNK_SIZE = 1000;
    let allData = [];
    let page = 0;
    let keepFetching = true;

    while (keepFetching) {
        const from = page * CHUNK_SIZE;
        const to = from + CHUNK_SIZE - 1;
        const { data, error } = await queryBuilder.range(from, to);
        if (error) throw error;
        if (data && data.length > 0) {
            allData.push(...data);
            if (data.length < CHUNK_SIZE) {
                keepFetching = false;
            } else {
                page++;
            }
        } else {
            keepFetching = false;
        }
    }
    return allData;
}

// GET - Fetch transactions based on type
export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url)
        const type = searchParams.get('type') // sales, purchase, quotation, receipt, payment, all
        const customerId = searchParams.get('customer_id')
        const accountId = searchParams.get('account_id')
        const startDate = searchParams.get('start_date')
        const endDate = searchParams.get('end_date')
        const jobId = searchParams.get('job_id')
        const limitParam = searchParams.get('limit')
        const limit = limitParam ? parseInt(limitParam, 10) : null

        const isUUID = (val) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

        if (customerId && !isUUID(customerId)) return NextResponse.json({ success: true, data: [] });
        if (accountId && !isUUID(accountId)) return NextResponse.json({ success: true, data: [] });
        if (jobId && !isUUID(jobId)) return NextResponse.json({ success: true, data: [] });

        if (!type) {
            return NextResponse.json({ success: false, error: 'Missing type' }, { status: 400 });
        }

        if (type === 'all') {
            const tables = ['sales_invoices', 'purchase_invoices', 'receipt_vouchers', 'payment_vouchers'];
            const results = await Promise.all(tables.map(async (table) => {
                const fkAlias = table === 'receipt_vouchers' ? 'accounts:accounts!receipt_vouchers_account_id_fkey(name, mobile, email, address, gstin)' : (table === 'payment_vouchers' ? 'accounts:accounts!payment_vouchers_account_id_fkey(name, mobile, email, address, gstin)' : 'accounts(name, mobile, email, address, gstin)');
                let query = supabase.from(table).select(`*, ${fkAlias}, jobs(job_number, technician_name)`).order('date', { ascending: false });
                if (accountId) query = query.eq('account_id', accountId)
                if (startDate) query = query.gte('date', startDate)
                if (endDate) query = query.lte('date', endDate)
                const data = await fetchAllRows(query, limit);
                return (data || []).map(item => ({ ...item, type: table.split('_')[0] }))
            }));

            const merged = results.flat().sort((a, b) => new Date(b.date) - new Date(a.date))
            return NextResponse.json({ success: true, data: limit ? merged.slice(0, limit) : merged })
        }

        if (!tableMap[type]) {
            return NextResponse.json({ success: false, error: 'Invalid transaction type' }, { status: 400 });
        }

        const tableName = tableMap[type];
        const fkAlias = tableName === 'receipt_vouchers' ? 'accounts:accounts!receipt_vouchers_account_id_fkey(name, mobile, email, address, gstin)' : (tableName === 'payment_vouchers' ? 'accounts:accounts!payment_vouchers_account_id_fkey(name, mobile, email, address, gstin)' : 'accounts(name, mobile, email, address, gstin)');

        const status = searchParams.get('status')
        const hasStatusFilter = !!status

        let query = supabase
            .from(tableName)
            .select(`*, ${fkAlias}, jobs(job_number, technician_name)`)
            .order('date', { ascending: false })

        if (hasStatusFilter) {
            query = query.in('status', status.split(','))
        }

        const txId = searchParams.get('id')
        if (txId && isUUID(txId)) query = query.eq('id', txId)
        if (customerId) query = query.eq('account_id', customerId)
        if (accountId) query = query.eq('account_id', accountId)
        if (startDate) query = query.gte('date', startDate)
        if (endDate) query = query.lte('date', endDate)
        if (jobId) query = query.eq('job_id', jobId)
        const poReference = searchParams.get('po_reference')
        if (poReference) query = query.eq('po_reference', poReference)

        const includeArchived = searchParams.get('include_archived') === '1' || searchParams.get('include_archived') === 'true';
        if (!includeArchived && type !== 'receipt' && type !== 'payment') {
            query = query.neq('status', 'archived');
        }

        const data = await fetchAllRows(query, limit);

        return NextResponse.json({ success: true, data })
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}

// POST - Create new transaction
export async function POST(request) {
    try {
        const { searchParams } = new URL(request.url)
        const type = searchParams.get('type')
        const body = await request.json()

        if (!type || !tableMap[type]) {
            return NextResponse.json({ success: false, error: 'Invalid or missing transaction type' }, { status: 400 });
        }

        const tableName = tableMap[type];

        // ── Definitive per-table column allowlists (derived from actual schema) ──
        // Only columns that actually exist in each table are kept.
        const tableColumns = {
            sales:    ['invoice_number','reference','account_id','account_name','account_phone','account_mobile','account_email','account_gstin','account_state','account_address','date','items','billing_address','shipping_address','subtotal','discount','cgst','sgst','igst','total_tax','total_amount','paid_amount','items_subtotal','charges_total','status','notes','terms','job_id','technician_id','technician_name'],
            purchase: ['invoice_number','vendor_invoice_number','po_reference','reference','account_id','account_name','account_phone','account_email','date','items','billing_address','subtotal','discount','cgst','sgst','igst','total_tax','total_amount','status','notes','category','job_id','handed_to_service_center','paid_by'],
            quotation:['quote_number','reference','account_id','account_name','account_phone','account_mobile','account_email','account_gstin','account_state','account_address','date','items','billing_address','shipping_address','subtotal','discount','cgst','sgst','igst','total_tax','total_amount','status','notes','terms','valid_until','job_id','technician_id','technician_name'],
            receipt:  ['receipt_number','reference','reference_number','account_id','account_name','date','amount','payment_mode','payment_account_id','narration','job_id','status','source','created_by'],
            payment:  ['payment_number','reference','reference_number','account_id','account_name','date','amount','payment_mode','payment_account_id','narration','job_id','status','source','created_by'],
        };

        const allowedCols = tableColumns[type];
        const payload = {};
        if (allowedCols) {
            allowedCols.forEach(col => {
                if (body[col] !== undefined) {
                    payload[col] = body[col] === '' ? null : body[col];
                }
            });
        } else {
            // Unknown type — fall through with minimal strip
            Object.assign(payload, body);
            delete payload.__formType;
            Object.keys(payload).forEach(key => {
                if (payload[key] === '') payload[key] = null;
            });
        }

        // Ensure account_name is populated if account_id is provided (avoids DB not-null constraint failure)
        if (payload.account_id && !payload.account_name) {
            const { data: acc } = await supabase.from('accounts').select('name').eq('id', payload.account_id).maybeSingle();
            if (acc?.name) payload.account_name = acc.name;
        }

        // Auto-assign sequential voucher numbers via voucher_settings when not sent or flagged auto_number
        const numFieldMap = {
            sales: 'invoice_number',
            purchase: 'invoice_number',
            quotation: 'quote_number',
            receipt: 'receipt_number',
            payment: 'payment_number',
        };
        const numField = numFieldMap[type];
        if (numField && (body.auto_number === true || !payload[numField])) {
            const seqNum = await getNextVoucherNumber(type);
            if (seqNum) {
                payload[numField] = seqNum;
            } else if (type === 'purchase' && !payload[numField]) {
                payload[numField] = `EXP-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
            }
        }

        // Prevent duplicate sales invoices for the same job
        if (type === 'sales' && payload.job_id) {
            const { data: existingInvoice } = await supabase
                .from('sales_invoices')
                .select('*')
                .eq('job_id', payload.job_id)
                .neq('status', 'cancelled')
                .maybeSingle();

            if (existingInvoice) {
                console.log(`[DUPLICATE CHECK] Sales invoice already exists for job_id ${payload.job_id}: ${existingInvoice.invoice_number}`);
                return NextResponse.json({ success: true, data: existingInvoice });
            }
        }

        // Prevent duplicate receipt vouchers (highly common due to retried offline syncs)
        if (type === 'receipt' && payload.receipt_number) {
            const { data: existingReceipt } = await supabase
                .from('receipt_vouchers')
                .select('*')
                .eq('receipt_number', payload.receipt_number)
                .maybeSingle();

            if (existingReceipt) {
                console.log(`[DUPLICATE CHECK] Receipt already exists: ${existingReceipt.receipt_number}`);
                return NextResponse.json({ success: true, data: existingReceipt });
            }
        }

        // Prevent duplicate payment vouchers
        if (type === 'payment' && payload.payment_number) {
            const { data: existingPayment } = await supabase
                .from('payment_vouchers')
                .select('*')
                .eq('payment_number', payload.payment_number)
                .maybeSingle();

            if (existingPayment) {
                console.log(`[DUPLICATE CHECK] Payment already exists: ${existingPayment.payment_number}`);
                return NextResponse.json({ success: true, data: existingPayment });
            }
        }

        // Auto-assign payment_account_id for receipts and payments if not explicitly passed
        if ((type === 'receipt' || type === 'payment') && !payload.payment_account_id) {
            const { data: allAccs } = await supabase.from('accounts').select('id, name, under');
            const isCashMode = (payload.payment_mode || '').toLowerCase() === 'cash';
            const fallbackAcc = isCashMode
                ? (allAccs?.find(a => a.under?.toLowerCase().includes('cash') || a.name?.toLowerCase().includes('cash')))
                : (allAccs?.find(a => a.under?.toLowerCase().includes('bank') && a.name?.toLowerCase().includes('current')) || allAccs?.find(a => a.under?.toLowerCase().includes('bank')));
            if (fallbackAcc) payload.payment_account_id = fallbackAcc.id;
        }

        const { data, error } = await supabase
            .from(tableName)
            .insert([payload])
            .select()
            .single()

        if (error) throw error

        // ── AUTO-JOURNAL ──
        await syncJournalEntry(type, data);

        // ── Deduct Physical Stock for Company Technicians Only (Never Service Partners) ──
        if (type === 'sales' && data.technician_id && data.items && Array.isArray(data.items) && !body.skip_stock_deduction) {
            try {
                let skipStockForWorker = false;
                const { data: worker } = await supabase
                    .from('technicians')
                    .select('app_access')
                    .eq('id', data.technician_id)
                    .maybeSingle();
                if (worker?.app_access === 'service_partner') {
                    skipStockForWorker = true;
                } else if (data.job_id) {
                    const { data: linkedJob } = await supabase
                        .from('jobs')
                        .select('is_partner_job')
                        .eq('id', data.job_id)
                        .maybeSingle();
                    if (linkedJob?.is_partner_job) skipStockForWorker = true;
                }

                for (const item of (skipStockForWorker ? [] : data.items)) {
                    const prodId = item.productId || item.product_id;
                    const qty = Number(item.qty) || 1;
                    if (prodId) {
                        // Fetch item details from inventory to check if it's a product
                        const { data: invItem } = await supabase
                            .from('inventory')
                            .select('type')
                            .eq('id', prodId)
                            .maybeSingle();

                        if (invItem && invItem.type === 'service') {
                            // Skip stock adjustments for service charges
                            continue;
                        }

                        // Fetch current stock
                        const { data: currentStock } = await supabase
                            .from('technician_stock')
                            .select('quantity')
                            .eq('technician_id', data.technician_id)
                            .eq('product_id', prodId)
                            .maybeSingle();

                        const currentQty = currentStock ? currentStock.quantity : 0;
                        const newQty = currentQty - qty;

                        // Upsert new stock level
                        await supabase
                            .from('technician_stock')
                            .upsert({
                                technician_id: data.technician_id,
                                product_id: prodId,
                                quantity: newQty,
                                updated_at: new Date().toISOString()
                            }, {
                                onConflict: 'technician_id,product_id'
                            });

                        // Log transaction audit
                        await supabase
                            .from('technician_stock_transactions')
                            .insert({
                                technician_id: data.technician_id,
                                product_id: prodId,
                                quantity: -qty,
                                transaction_type: 'sale',
                                reference_id: data.id,
                                notes: `Consumed by sales invoice ${data.invoice_number} for job ${data.job_id || ''}`,
                                created_by: data.technician_name || 'System'
                            });
                    }
                }
            } catch (err) {
                console.error('[STOCK DEDUCTION ERROR]:', err);
            }
        }

        // ── Save invoice allocations (many-to-many) ──────────────────────────
        const allocations = body.allocations || [];
        if (allocations.length > 0 && (type === 'receipt' || type === 'payment')) {
            const allocationTable = type === 'receipt'
                ? 'receipt_voucher_allocations'
                : 'payment_voucher_allocations';
            const voucherIdField = type === 'receipt' ? 'receipt_voucher_id' : 'payment_voucher_id';
            const invoiceIdField = type === 'receipt' ? 'invoice_id' : 'purchase_invoice_id';

            const allocationRows = allocations
                .filter(a => a.invoice_id && parseFloat(a.amount_applied) > 0)
                .map(a => ({
                    [voucherIdField]: data.id,
                    [invoiceIdField]: a.invoice_id,
                    amount_applied: parseFloat(a.amount_applied),
                    ...(type === 'payment' ? { purchase_invoice_ref: a.invoice_ref } : {}),
                }));

            if (allocationRows.length > 0) {
                await supabase.from(allocationTable).insert(allocationRows);

                // Update paid_amount on each referenced sales or purchase invoice
                const invoiceTable = type === 'receipt' ? 'sales_invoices' : 'purchase_invoices';
                for (const alloc of allocationRows) {
                    const invId = type === 'receipt' ? alloc.invoice_id : alloc.purchase_invoice_id;
                    const { data: invData } = await supabase
                        .from(invoiceTable)
                        .select('paid_amount, total_amount')
                        .eq('id', invId)
                        .single();
                    if (invData) {
                        const newPaid = (parseFloat(invData.paid_amount) || 0) + alloc.amount_applied;
                        const newStatus = newPaid >= (parseFloat(invData.total_amount) || 0) ? 'paid' : 'partial';
                        await supabase.from(invoiceTable)
                            .update({ paid_amount: newPaid, status: newStatus })
                            .eq('id', invId);
                    }
                }
            }
        }

        // ── Auto-reconciliation for Sales Invoices (match existing receipts for job_id) ──
        if (type === 'sales' && data.job_id) {
            try {
                const { data: jobReceipts } = await supabase
                    .from('receipt_vouchers')
                    .select('id, amount, status')
                    .eq('job_id', data.job_id)
                    .neq('status', 'cancelled');

                if (jobReceipts && jobReceipts.length > 0) {
                    const clearedReceipts = jobReceipts.filter(r => r.status === 'cleared');
                    const totalCleared = clearedReceipts.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0);

                    // Insert allocation records
                    for (const r of jobReceipts) {
                        await supabase.from('receipt_voucher_allocations').insert({
                            receipt_voucher_id: r.id,
                            invoice_id: data.id,
                            amount_applied: parseFloat(r.amount) || 0
                        }).catch(() => {});
                    }

                    const invTotal = parseFloat(data.total_amount) || 0;
                    const newStatus = totalCleared >= invTotal && invTotal > 0 ? 'paid' : (totalCleared > 0 ? 'partial' : (data.status || 'unpaid'));

                    await supabase.from('sales_invoices')
                        .update({ paid_amount: totalCleared, status: newStatus })
                        .eq('id', data.id);

                    data.paid_amount = totalCleared;
                    data.status = newStatus;
                }
            } catch (autoAllocErr) {
                console.error('[AUTO-ALLOCATION SALES POST ERROR]:', autoAllocErr);
            }
        }

        // ── Auto-reconciliation for Receipts (match existing invoice for job_id if no manual allocations) ──
        if (type === 'receipt' && data.job_id && allocations.length === 0) {
            try {
                const { data: linkedInv } = await supabase
                    .from('sales_invoices')
                    .select('id, paid_amount, total_amount, status')
                    .eq('job_id', data.job_id)
                    .neq('status', 'cancelled')
                    .maybeSingle();

                if (linkedInv) {
                    const recAmt = parseFloat(data.amount) || 0;
                    await supabase.from('receipt_voucher_allocations').insert({
                        receipt_voucher_id: data.id,
                        invoice_id: linkedInv.id,
                        amount_applied: recAmt
                    }).catch(() => {});

                    if (data.status === 'cleared') {
                        const newPaid = (parseFloat(linkedInv.paid_amount) || 0) + recAmt;
                        const newStatus = newPaid >= (parseFloat(linkedInv.total_amount) || 0) ? 'paid' : 'partial';
                        await supabase.from('sales_invoices')
                            .update({ paid_amount: newPaid, status: newStatus })
                            .eq('id', linkedInv.id);
                    }
                }
            } catch (autoRecAllocErr) {
                console.error('[AUTO-ALLOCATION RECEIPT POST ERROR]:', autoRecAllocErr);
            }
        }

        // Log interaction
        const info = createdInteractionMap[type];
        if (info) {
            logInteractionServer({
                type: info.type,
                category: info.category,
                invoiceId: data.reference || data.invoice_number || String(data.id),
                customerId: data.account_id ? String(data.account_id) : null,
                customerName: data.account_name || null,
                performedByName: body.created_by || 'Admin',
                description: `${info.label} created: ${data.reference || data.invoice_number || data.id}`,
                source: 'Admin',
            });
        }

        // Fire in-app + push notification for customer-facing document types
        const notifEventMap = {
            sales:     'sales_invoice_created',
            quotation: 'quotation_sent',
        };
        const notifEvent = notifEventMap[type];
        const isInternalAccount = !data.account_id || 
            data.account_id === '93e8c6cc-a40f-4150-98e0-c469530bd1b9' || 
            data.account_id === '8eaf830c-547b-411c-b93b-f3912e995206' || 
            data.account_id === 'fb2512f4-c3c3-44ae-9dcf-0b750b5294a6' || 
            data.account_id === '3070761d-3529-4038-8eda-a4c7728a41c6' || 
            data.account_name?.toLowerCase().includes('cash') ||
            data.account_name?.toLowerCase().includes('clearing') ||
            data.account_name?.toLowerCase().includes('bank');

        if (notifEvent && data.account_id && !isInternalAccount) {
            await fireNotification(notifEvent, {
                job_id: data.job_id ? String(data.job_id) : undefined,
                customer_id: String(data.account_id),
                customer_name: data.account_name || undefined,
            }).catch(err => console.error(`[transactions/${type}/fireNotification]:`, err.message));
        }

        // Send notifications to Admin and Technician when a Cash receipt is collected
        if (type === 'receipt' && data.payment_mode?.toLowerCase() === 'cash' && data.status === 'pending_verification' && data.job_id) {
            try {
                const { data: job } = await supabase
                    .from('jobs')
                    .select('job_number, technician_id, technician_name, customer_name')
                    .eq('id', data.job_id)
                    .single();
                if (job) {
                    const amountVal = data.amount || 0;
                    const techLabel = job.technician_name || data.created_by || 'Technician';
                    const jobNum = job.job_number || data.job_id;

                    // Admin notification
                    await supabase.from('app_notifications').insert({
                        recipient_type: 'admin',
                        recipient_id: 'admin',
                        title: 'Payment Collected',
                        message: `${techLabel} collected ₹${amountVal} cash for Job #${jobNum} (Customer: ${job.customer_name || 'Walk-in'}).`,
                        link: '/admin',
                        is_read: false
                    });

                    // Technician notification
                    if (job.technician_id) {
                        await supabase.from('app_notifications').insert({
                            recipient_type: 'technician',
                            recipient_id: String(job.technician_id),
                            title: 'Payment Collected',
                            message: `Cash payment of ₹${amountVal} collected for Job #${jobNum} is pending admin verification.`,
                            link: '/technician/dashboard',
                            is_read: false
                        });
                    }
                }
            } catch (notifErr) {
                console.error('[transactions/receipt/postNotif] failed:', notifErr.message);
            }
        }

        return NextResponse.json({ success: true, data })
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}

// PUT - Update transaction
export async function PUT(request) {
    try {
        const { searchParams } = new URL(request.url)
        const type = searchParams.get('type')
        const body = await request.json()
        const { id, ...rawUpdates } = body

        if (!type || !tableMap[type]) {
            return NextResponse.json({ success: false, error: 'Invalid or missing transaction type' }, { status: 400 });
        }

        const tableName = tableMap[type];

        // ── Same column allowlist as POST — strip any computed/UI-only fields ──
        const tableColumns = {
            sales:    ['invoice_number','reference','account_id','account_name','account_phone','account_mobile','account_email','account_gstin','account_state','account_address','date','items','billing_address','shipping_address','subtotal','discount','cgst','sgst','igst','total_tax','total_amount','items_subtotal','charges_total','paid_amount','status','notes','terms','job_id','technician_id','technician_name'],
            purchase: ['invoice_number','vendor_invoice_number','po_reference','reference','account_id','account_name','account_phone','account_email','date','items','billing_address','subtotal','discount','cgst','sgst','igst','total_tax','total_amount','status','notes','category','job_id','handed_to_service_center','paid_by'],
            quotation:['quote_number','reference','account_id','account_name','account_phone','account_mobile','account_email','account_gstin','account_state','account_address','date','items','billing_address','shipping_address','subtotal','discount','cgst','sgst','igst','total_tax','total_amount','status','notes','terms','valid_until','job_id','technician_id','technician_name'],
            receipt:  ['receipt_number','reference','reference_number','account_id','account_name','date','amount','payment_mode','payment_account_id','narration','job_id','status','source','created_by'],
            payment:  ['payment_number','reference','reference_number','account_id','account_name','date','amount','payment_mode','payment_account_id','narration','job_id','status','source','created_by'],
        };

        const allowedCols = tableColumns[type];
        const protectedNumFields = {
            sales: 'invoice_number',
            purchase: 'invoice_number',
            quotation: 'quote_number',
            receipt: 'receipt_number',
            payment: 'payment_number',
        };
        const protectedField = protectedNumFields[type];
        const updates = {};
        if (allowedCols) {
            allowedCols.forEach(col => {
                if (col === protectedField) return;
                if (rawUpdates[col] !== undefined) {
                    updates[col] = rawUpdates[col] === '' ? null : rawUpdates[col];
                }
            });
        } else {
            Object.assign(updates, rawUpdates);
            Object.keys(updates).forEach(key => {
                if (updates[key] === '') updates[key] = null;
            });
        }

        if ((type === 'receipt' || type === 'payment') && !updates.payment_account_id && updates.payment_mode) {
            const { data: allAccs } = await supabase.from('accounts').select('id, name, under');
            const isCashMode = (updates.payment_mode || '').toLowerCase() === 'cash';
            const fallbackAcc = isCashMode
                ? (allAccs?.find(a => a.under?.toLowerCase().includes('cash') || a.name?.toLowerCase().includes('cash')))
                : (allAccs?.find(a => a.under?.toLowerCase().includes('bank') && a.name?.toLowerCase().includes('current')) || allAccs?.find(a => a.under?.toLowerCase().includes('bank')));
            if (fallbackAcc) updates.payment_account_id = fallbackAcc.id;
        }

        const { data, error } = await supabase
            .from(tableName)
            .update(updates)
            .eq('id', id)
            .select()
            .single()

        if (error) throw error

        // ── AUTO-JOURNAL ──
        await syncJournalEntry(type, data);
        
        // ── Re-calculate Allocations (PUT) ──
        const allocations = body.allocations || [];
        if (type === 'receipt' || type === 'payment') {
            const allocationTable = type === 'receipt'
                ? 'receipt_voucher_allocations'
                : 'payment_voucher_allocations';
            const voucherIdField = type === 'receipt' ? 'receipt_voucher_id' : 'payment_voucher_id';
            const invoiceTable = type === 'receipt' ? 'sales_invoices' : 'purchase_invoices';
            const invoiceIdField = type === 'receipt' ? 'invoice_id' : 'purchase_invoice_id';

            // 1. Fetch existing allocations
            const { data: existingAllocs } = await supabase
                .from(allocationTable)
                .select('*')
                .eq(voucherIdField, id);

            // 2. Reverse existing allocations from invoice paid_amount
            if (existingAllocs && existingAllocs.length > 0) {
                for (const oldAlloc of existingAllocs) {
                    const invId = type === 'receipt' ? oldAlloc.invoice_id : oldAlloc.purchase_invoice_id;
                    const { data: invData } = await supabase
                        .from(invoiceTable)
                        .select('paid_amount, total_amount')
                        .eq('id', invId)
                        .single();
                        
                    if (invData) {
                        const reversedPaid = Math.max(0, (parseFloat(invData.paid_amount) || 0) - parseFloat(oldAlloc.amount_applied));
                        const reversedStatus = reversedPaid >= (parseFloat(invData.total_amount) || 0) ? 'paid' : (reversedPaid > 0 ? 'partial' : 'unpaid');
                        await supabase.from(invoiceTable).update({ paid_amount: reversedPaid, status: reversedStatus }).eq('id', invId);
                    }
                }
                // 3. Clear existing allocations in DB
                await supabase.from(allocationTable).delete().eq(voucherIdField, id);
            }

            // 4. Apply new allocations
            const allocationRows = allocations
                .filter(a => a.invoice_id && parseFloat(a.amount_applied) > 0)
                .map(a => ({
                    [voucherIdField]: id,
                    [invoiceIdField]: a.invoice_id,
                    amount_applied: parseFloat(a.amount_applied),
                    ...(type === 'payment' ? { purchase_invoice_ref: a.invoice_ref } : {}),
                }));

            if (allocationRows.length > 0) {
                await supabase.from(allocationTable).insert(allocationRows);

                // 5. Increment paid_amount on invoice
                for (const newAlloc of allocationRows) {
                    const invId = type === 'receipt' ? newAlloc.invoice_id : newAlloc.purchase_invoice_id;
                    const { data: invData } = await supabase
                        .from(invoiceTable)
                        .select('paid_amount, total_amount')
                        .eq('id', invId)
                        .single();
                        
                    if (invData) {
                        const newPaid = (parseFloat(invData.paid_amount) || 0) + newAlloc.amount_applied;
                        const newStatus = newPaid >= (parseFloat(invData.total_amount) || 0) ? 'paid' : 'partial';
                        await supabase.from(invoiceTable).update({ paid_amount: newPaid, status: newStatus }).eq('id', invId);
                    }
                }
            }
        }

        // ── Auto-reconciliation for Receipts on status update (e.g. Admin Verification) ──
        if (type === 'receipt' && allocations.length === 0) {
            try {
                if (data.status === 'cleared') {
                    // Check if an allocation already exists for this receipt
                    let { data: existingAllocs } = await supabase
                        .from('receipt_voucher_allocations')
                        .select('invoice_id, amount_applied')
                        .eq('receipt_voucher_id', data.id);

                    // If no allocation exists, match with sales invoice by job_id
                    if ((!existingAllocs || existingAllocs.length === 0) && data.job_id) {
                        const { data: invByJob } = await supabase
                            .from('sales_invoices')
                            .select('id, paid_amount, total_amount')
                            .eq('job_id', data.job_id)
                            .neq('status', 'cancelled')
                            .maybeSingle();

                        if (invByJob) {
                            const recAmt = parseFloat(data.amount) || 0;
                            await supabase.from('receipt_voucher_allocations').insert({
                                receipt_voucher_id: data.id,
                                invoice_id: invByJob.id,
                                amount_applied: recAmt
                            }).catch(() => {});
                            existingAllocs = [{ invoice_id: invByJob.id, amount_applied: recAmt }];
                        }
                    }

                    // Recalculate paid_amount and status for all allocated invoices
                    if (existingAllocs && existingAllocs.length > 0) {
                        for (const alloc of existingAllocs) {
                            const { data: allClearedAllocs } = await supabase
                                .from('receipt_voucher_allocations')
                                .select('amount_applied, receipt_vouchers!inner(status)')
                                .eq('invoice_id', alloc.invoice_id)
                                .eq('receipt_vouchers.status', 'cleared');

                            const totalPaid = (allClearedAllocs || []).reduce((s, a) => s + (parseFloat(a.amount_applied) || 0), 0);
                            const { data: currentInv } = await supabase
                                .from('sales_invoices')
                                .select('total_amount')
                                .eq('id', alloc.invoice_id)
                                .single();

                            if (currentInv) {
                                const invTotal = parseFloat(currentInv.total_amount) || 0;
                                const newStatus = totalPaid >= invTotal && invTotal > 0 ? 'paid' : (totalPaid > 0 ? 'partial' : 'unpaid');
                                await supabase.from('sales_invoices').update({ paid_amount: totalPaid, status: newStatus }).eq('id', alloc.invoice_id);
                            }
                        }
                    }
                } else if (data.status === 'rejected' || data.status === 'cancelled') {
                    // Receipt rejected/cancelled: recompute without this receipt
                    const { data: existingAllocs } = await supabase
                        .from('receipt_voucher_allocations')
                        .select('invoice_id, amount_applied')
                        .eq('receipt_voucher_id', data.id);

                    if (existingAllocs && existingAllocs.length > 0) {
                        for (const alloc of existingAllocs) {
                            const { data: allClearedAllocs } = await supabase
                                .from('receipt_voucher_allocations')
                                .select('amount_applied, receipt_vouchers!inner(status)')
                                .eq('invoice_id', alloc.invoice_id)
                                .eq('receipt_vouchers.status', 'cleared')
                                .neq('receipt_voucher_id', data.id);

                            const totalPaid = (allClearedAllocs || []).reduce((s, a) => s + (parseFloat(a.amount_applied) || 0), 0);
                            const { data: currentInv } = await supabase
                                .from('sales_invoices')
                                .select('total_amount')
                                .eq('id', alloc.invoice_id)
                                .single();

                            if (currentInv) {
                                const invTotal = parseFloat(currentInv.total_amount) || 0;
                                const newStatus = totalPaid >= invTotal && invTotal > 0 ? 'paid' : (totalPaid > 0 ? 'partial' : 'unpaid');
                                await supabase.from('sales_invoices').update({ paid_amount: totalPaid, status: newStatus }).eq('id', alloc.invoice_id);
                            }
                        }
                    }
                }
            } catch (autoReconcileErr) {
                console.error('[AUTO-RECONCILIATION PUT ERROR]:', autoReconcileErr);
            }
        }

        // Log interaction
        const info = editedInteractionMap[type];
        if (info) {
            logInteractionServer({
                type: info.type,
                category: info.category,
                invoiceId: data.reference || data.invoice_number || String(id),
                customerId: data.account_id ? String(data.account_id) : null,
                customerName: data.account_name || null,
                performedByName: body.updated_by || 'Admin',
                description: `${info.label} edited: ${data.reference || data.invoice_number || id}`,
                source: 'Admin',
            });
        }

        // Send notifications to Admin and Technician when a Cash receipt is reviewed & cleared/posted
        if (type === 'receipt' && data.payment_mode?.toLowerCase() === 'cash' && data.status === 'cleared' && data.job_id) {
            try {
                const { data: job } = await supabase
                    .from('jobs')
                    .select('job_number, technician_id, technician_name, customer_name')
                    .eq('id', data.job_id)
                    .single();
                if (job) {
                    const amountVal = data.amount || 0;
                    const techLabel = job.technician_name || data.created_by || 'Technician';
                    const jobNum = job.job_number || data.job_id;

                    // Admin notification
                    await supabase.from('app_notifications').insert({
                        recipient_type: 'admin',
                        recipient_id: 'admin',
                        title: 'Payment Verified & Posted',
                        message: `Payment of ₹${amountVal} cash for Job #${jobNum} collected by ${techLabel} has been reviewed and posted.`,
                        link: '/admin',
                        is_read: false
                    });

                    // Technician notification
                    if (job.technician_id) {
                        await supabase.from('app_notifications').insert({
                            recipient_type: 'technician',
                            recipient_id: String(job.technician_id),
                            title: 'Payment Verified & Posted',
                            message: `Your collected cash payment of ₹${amountVal} for Job #${jobNum} has been reviewed and verified by admin.`,
                            link: '/technician/dashboard',
                            is_read: false
                        });
                    }
                }
            } catch (notifErr) {
                console.error('[transactions/receipt/putNotif] failed:', notifErr.message);
            }
        }

        return NextResponse.json({ success: true, data })
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}

// DELETE - Delete transaction
export async function DELETE(request) {
    try {
        const { searchParams } = new URL(request.url)
        const type = searchParams.get('type')
        const id = searchParams.get('id')
        const jobId = searchParams.get('job_id')

        if (!type || !tableMap[type]) {
            return NextResponse.json({ success: false, error: 'Invalid or missing transaction type' }, { status: 400 });
        }

        const tableName = tableMap[type];

        const isUUID = (val) => val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
        
        let targetId = id;
        if (!isUUID(targetId)) {
            if (jobId && isUUID(jobId)) {
                const { data: record } = await supabase
                    .from(tableName)
                    .select('id')
                    .eq('job_id', jobId)
                    .maybeSingle();
                if (record) {
                    targetId = record.id;
                }
            }
        }

        if (!isUUID(targetId)) {
            return NextResponse.json({ success: false, error: `Invalid transaction ID: "${id || ''}"` }, { status: 400 });
        }

        // ── Reverse Allocations Before Deletion ──
        if (type === 'receipt' || type === 'payment') {
            const allocationTable = type === 'receipt' ? 'receipt_voucher_allocations' : 'payment_voucher_allocations';
            const voucherIdField = type === 'receipt' ? 'receipt_voucher_id' : 'payment_voucher_id';
            const invoiceTable = type === 'receipt' ? 'sales_invoices' : 'purchase_invoices';

            // 1. Fetch allocations to reverse
            const { data: existingAllocs } = await supabase
                .from(allocationTable)
                .select('*')
                .eq(voucherIdField, targetId);

            if (existingAllocs && existingAllocs.length > 0) {
                for (const oldAlloc of existingAllocs) {
                    const invId = type === 'receipt' ? oldAlloc.invoice_id : oldAlloc.purchase_invoice_id;
                    const { data: invData } = await supabase
                        .from(invoiceTable)
                        .select('paid_amount, total_amount')
                        .eq('id', invId)
                        .single();
                        
                    if (invData) {
                        const reversedPaid = Math.max(0, (parseFloat(invData.paid_amount) || 0) - parseFloat(oldAlloc.amount_applied));
                        const reversedStatus = reversedPaid >= (parseFloat(invData.total_amount) || 0) ? 'paid' : (reversedPaid > 0 ? 'partial' : 'unpaid');
                        await supabase.from(invoiceTable).update({ paid_amount: reversedPaid, status: reversedStatus }).eq('id', invId);
                    }
                }
            }
        }

        // ── Return Stock If Invoice is Deleted ──
        if (type === 'sales') {
            try {
                const { data: invoice } = await supabase
                    .from('sales_invoices')
                    .select('technician_id, technician_name, items, invoice_number, job_id')
                    .eq('id', targetId)
                    .single();

                if (invoice && invoice.technician_id && invoice.items && Array.isArray(invoice.items)) {
                    for (const item of invoice.items) {
                        const prodId = item.productId || item.product_id;
                        const qty = Number(item.qty) || 1;
                        if (prodId) {
                            // Fetch item details from inventory to check if it's a product
                            const { data: invItem } = await supabase
                                .from('inventory')
                                .select('type')
                                .eq('id', prodId)
                                .maybeSingle();

                            if (invItem && invItem.type === 'service') {
                                // Skip stock adjustments for service charges
                                continue;
                            }

                            // Add back to stock
                            const { data: currentStock } = await supabase
                                .from('technician_stock')
                                .select('quantity')
                                .eq('technician_id', invoice.technician_id)
                                .eq('product_id', prodId)
                                .maybeSingle();

                            const currentQty = currentStock ? currentStock.quantity : 0;
                            const newQty = currentQty + qty;

                            await supabase
                                .from('technician_stock')
                                .upsert({
                                    technician_id: invoice.technician_id,
                                    product_id: prodId,
                                    quantity: newQty,
                                    updated_at: new Date().toISOString()
                                }, {
                                    onConflict: 'technician_id,product_id'
                                });

                            // Insert transaction log
                            await supabase
                                .from('technician_stock_transactions')
                                .insert({
                                    technician_id: invoice.technician_id,
                                    product_id: prodId,
                                    quantity: qty,
                                    transaction_type: 'return',
                                    reference_id: targetId,
                                    notes: `Returned due to deletion of sales invoice ${invoice.invoice_number}`,
                                    created_by: 'System'
                                });
                        }
                    }
                }
            } catch (err) {
                console.error('[STOCK REVERSAL ERROR]:', err);
            }
        }

        const { error } = await supabase
            .from(tableName)
            .delete()
            .eq('id', targetId)

        if (error) throw error

        // ── Clean up orphaned auto-journals ──
        await supabase.from('journal_entries').delete().eq('reference_id', targetId);

        return NextResponse.json({ success: true })
    } catch (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }
}


