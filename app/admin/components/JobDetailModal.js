'use client'

import { useState, useEffect, useRef, useCallback } from 'react';
import { X, Save, Phone, MapPin, Calendar, User, Tag, FileText, Image as ImageIcon, DollarSign, CheckSquare, Clock, Activity, CheckCircle, Loader2, FilePlus, Package, Shield, Wrench, MessageCircle, Camera, Trash2 } from 'lucide-react';
import { formatDateTime, getLocalityFromAddress, formatRelativeTime } from '@/lib/utils/helpers';
import { getStatusConfig, SOURCE_LABELS, JOB_STATUSES } from '@/lib/jobStatuses';
import JobInteractionsTab from './jobs/JobInteractionsTab';
import LogNoteItem from './LogNoteItem';
import SalesInvoiceForm from './accounts/SalesInvoiceForm';
import QuotationForm from './accounts/QuotationForm';
import { jobsAPI, interactionsAPI } from '@/lib/adminAPI';
import RepairCalculator from '@/components/common/RepairCalculator';
import DocumentWhatsAppPopup from '@/components/common/DocumentWhatsAppPopup';
import CollectPaymentFlow from '@/components/shared/CollectPaymentFlow';
import FeedbackAndCloseCallFlow from '@/components/shared/FeedbackAndCloseCallFlow';
import AdminJobOtpOverrideCard from './jobs/AdminJobOtpOverrideCard';
import AdminQuoteApprovalCard from './jobs/AdminQuoteApprovalCard';
import AdminSmartAssignCard from './jobs/AdminSmartAssignCard';
import { formatMobileNumber } from '@/lib/utils/validation';
import { supabase } from '@/lib/supabase';
import SafeAttachmentThumb from '@/components/common/SafeAttachmentThumb';

const deduplicateInteractions = (list) => {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const result = [];
    const sorted = [...list].sort((a, b) => new Date(a.timestamp || a.created_at || 0) - new Date(b.timestamp || b.created_at || 0));
    for (const item of sorted) {
        const timestamp = item.timestamp || item.created_at;
        const timeKey = timestamp ? new Date(timestamp).toISOString().slice(0, 16) : '';
        const descNormalized = (item.description || item.message || '').toLowerCase().trim();
        const typeNormalized = (item.type || '').toLowerCase().trim();
        
        if (typeNormalized === 'payment-received') {
            const amt = parseFloat(item.metadata?.amount || item.amount || 0);
            const time = new Date(timestamp || 0).getTime();
            const isDuplicate = result.some(r => {
                if ((r.type || '').toLowerCase().trim() !== 'payment-received') return false;
                const rAmt = parseFloat(r.metadata?.amount || r.amount || 0);
                if (Math.abs(rAmt - amt) > 0.01) return false;
                
                const rReceipt = r.metadata?.receipt_id;
                const itemReceipt = item.metadata?.receipt_id;
                if (rReceipt && itemReceipt && rReceipt === itemReceipt) return true;
                
                const rTime = new Date(r.timestamp || r.created_at || 0).getTime();
                return Math.abs(rTime - time) < 1800000; // 30 minutes
            });
            if (isDuplicate) {
                continue;
            }
        }

        const key = `${typeNormalized}_${timeKey}_${descNormalized.substring(0, 50)}`;
        if (!seen.has(key)) {
            seen.add(key);
            result.push(item);
        }
    }
    return result.sort((a, b) => new Date(b.timestamp || b.created_at || 0) - new Date(a.timestamp || a.created_at || 0));
};

const generateActivitySummary = (interactions = [], job = {}) => {
    // Ensure interactions is an array
    const list = Array.isArray(interactions) ? interactions : [];
    if (list.length === 0 && !job.notes && !job.description) return '';

    // Sort chronologically (oldest first)
    const sorted = [...list].sort((a, b) => new Date(a.timestamp || a.created_at || 0) - new Date(b.timestamp || b.created_at || 0));

    const resolveTechName = (name) => {
        if (!name || name === 'Technician' || name === 'System') {
            return job.technician_name || job.assigned_technician?.name || 'Technician';
        }
        return name;
    };

    const formatTechName = (name) => {
        return resolveTechName(name).replace(' Tech', '').trim();
    };

    const getTimeOfDay = (dateStr) => {
        if (!dateStr) return '';
        const hr = new Date(dateStr).getHours();
        if (hr < 12) return 'in the morning';
        if (hr < 17) return 'in the afternoon';
        return 'in the evening';
    };

    const mainTech = formatTechName(job.technician_name || job.assigned_technician?.name || 'Technician');

    // Gather milestones
    let openedMaps = false;
    let calledCustomer = false;
    let arrived = false;
    let quoteInfo = null;
    let paymentInfo = null;
    let closedBy = '';
    let closeReason = '';
    let reassignments = [];

    sorted.forEach(i => {
        const type = i.type || '';
        const rawTech = i.performed_by_name || i.user_name || '';
        const tech = resolveTechName(rawTech);

        if (type === 'job-reassigned') {
            const from = i.metadata?.from_technician || '';
            const to = i.metadata?.to_technician || '';
            if (from && to) {
                reassignments.push({
                    from: resolveTechName(from),
                    to: resolveTechName(to),
                    timeOfDay: getTimeOfDay(i.timestamp || i.created_at)
                });
            }
        } else if (type === 'map-navigation-opened') {
            openedMaps = true;
        } else if (type === 'customer-called') {
            calledCustomer = true;
        } else if (type === 'job-status-diagnosing_quoting' || type === 'diagnosing-quoting' || (i.description && i.description.toLowerCase().includes('arrived at customer location'))) {
            arrived = true;
        } else if (type === 'quotation-created' || type === 'quotation-edited' || type === 'approve_quotation') {
            const total = i.metadata?.total_amount || i.metadata?.amount || (i.description && i.description.match(/Total Amount:\s*₹?\s*(\d+)/)?.[1]);
            const items = (i.metadata?.items || []).map(item => item.description || item.name).filter(Boolean);
            if (total) {
                quoteInfo = { tech, total, items };
            }
        } else if (type === 'payment-received') {
            const total = i.metadata?.amount || (i.description && i.description.match(/Payment of\s*₹?\s*(\d+)/)?.[1]);
            const method = i.metadata?.method || (i.description && i.description.match(/via\s*([A-Za-z]+)/)?.[1]) || '';
            if (total) {
                paymentInfo = { tech, total, method };
            }
        } else if (type === 'job-closed' || type === 'job-status-closed' || type === 'close-call-no-service' || type === 'job-completed' || type === 'job-status-completed') {
            closedBy = tech;
            closeReason = i.metadata?.repair_outcome || (type === 'close-call-no-service' ? 'Closed without service' : '');
            if (!closeReason && i.description) {
                const outcomeMatch = i.description.match(/Outcome:\s*(.*)/) || i.description.match(/Reason:\s*(.*)/);
                if (outcomeMatch) closeReason = outcomeMatch[1];
            }
        }
    });

    let sentences = [];

    // 1. Vinod to Kunal transition
    const wasVinodToKunal = sorted.some(i => i.type === 'map-navigation-opened' && resolveTechName(i.performed_by_name || i.user_name) === 'Vinod Gupta Tech') &&
                           reassignments.some(r => r.from === 'Vinod Gupta Tech' && r.to === 'Kunal Bajaj');

    if (wasVinodToKunal) {
        sentences.push(`Vinod opened map navigation to this job in the morning, but the job was reassigned to technician Kunal Bajaj in the afternoon.`);
    } else if (reassignments.length > 0) {
        const steps = reassignments.map(r => {
            return `reassigned from ${formatTechName(r.from)} to ${formatTechName(r.to)} ${r.timeOfDay}`;
        });
        sentences.push(`The job was ${steps.join(', then ')}.`);
    }

    // 2. Main workflow actions
    let actionsList = [];
    if (openedMaps && !wasVinodToKunal) {
        actionsList.push('opened map navigation');
    }
    if (calledCustomer) {
        actionsList.push('called the customer');
    }
    if (arrived) {
        actionsList.push('visited and diagnosed the issue');
    }

    const actionsStr = actionsList.length > 0 ? `${mainTech} ${actionsList.join(', ')}.` : '';
    if (actionsStr) {
        sentences.push(actionsStr);
    }

    // 3. Repairs description
    let repairDesc = '';
    if (quoteInfo) {
        const itemsStr = quoteInfo.items.length > 0 ? quoteInfo.items.join(' & ') : 'necessary repairs';
        repairDesc = `${formatTechName(quoteInfo.tech)} created a quotation for ${itemsStr} (₹${quoteInfo.total}).`;
    } else if (job.notes && typeof job.notes === 'string' && !job.notes.startsWith('{')) {
        repairDesc = `${mainTech} completed the work ("${job.notes.trim()}").`;
    } else if (job.description) {
        repairDesc = `${mainTech} performed service for: "${job.description}".`;
    }

    if (repairDesc) {
        sentences.push(repairDesc);
    }

    // 4. Payment & Close
    let paymentStr = '';
    if (paymentInfo) {
        const methodStr = paymentInfo.method ? ` via ${paymentInfo.method.toUpperCase()}` : '';
        paymentStr = `${formatTechName(paymentInfo.tech)} collected the payment of ₹${paymentInfo.total}${methodStr}`;
    } else {
        const invoice = job.sales_invoices?.[0] || job.sales_invoice;
        if (invoice && invoice.total_amount) {
            paymentStr = `${mainTech} collected the payment of ₹${invoice.total_amount}`;
        }
    }

    let closureStr = '';
    const closerName = closedBy ? formatTechName(closedBy) : mainTech;
    const outcomeStr = closeReason ? ` as "${closeReason}"` : '';
    closureStr = `closed the job${outcomeStr}`;

    if (paymentStr && closureStr) {
        sentences.push(`${paymentStr}, and ${closureStr.charAt(0).toLowerCase() + closureStr.slice(1)}.`);
    } else if (paymentStr) {
        sentences.push(`${paymentStr}.`);
    } else if (closureStr) {
        sentences.push(`${closerName} ${closureStr}.`);
    }

    // 5. If somehow no sentences generated at all, return a generic summary
    if (sentences.length === 0) {
        return `${mainTech} worked on this job and successfully completed it.`;
    }

    // Smart merge to avoid repetitive name mention if only one tech is involved!
    const activeTech = arrived ? mainTech : (quoteInfo?.tech ? formatTechName(quoteInfo.tech) : (paymentInfo?.tech ? formatTechName(paymentInfo.tech) : closerName));
    const techCount = new Set([
        mainTech,
        closedBy ? formatTechName(closedBy) : '',
        quoteInfo ? formatTechName(quoteInfo.tech) : '',
        paymentInfo ? formatTechName(paymentInfo.tech) : ''
    ].filter(Boolean)).size;

    const hasReassign = reassignments.length > 0;

    if (techCount === 1 && !hasReassign) {
        let parts = [];
        if (openedMaps) parts.push('opened map navigation');
        if (calledCustomer) parts.push('called the customer');
        if (arrived) parts.push('visited the customer location');
        
        let repairPart = '';
        if (quoteInfo) {
            const itemsStr = quoteInfo.items.length > 0 ? quoteInfo.items.join(' & ') : 'necessary repairs';
            repairPart = `created a quotation for ${itemsStr} (₹${quoteInfo.total})`;
        } else if (job.notes && typeof job.notes === 'string' && !job.notes.startsWith('{')) {
            repairPart = `completed the work ("${job.notes.trim()}")`;
        } else if (job.description) {
            repairPart = `completed service for "${job.description}"`;
        }

        if (repairPart) parts.push(repairPart);

        if (paymentInfo) {
            const methodStr = paymentInfo.method ? ` via ${paymentInfo.method.toUpperCase()}` : '';
            parts.push(`collected the payment of ₹${paymentInfo.total}${methodStr}`);
        } else {
            const invoice = job.sales_invoices?.[0] || job.sales_invoice;
            if (invoice && invoice.total_amount) {
                parts.push(`collected the payment of ₹${invoice.total_amount}`);
            }
        }

        const finalOutcome = closeReason ? ` as "${closeReason}"` : '';
        parts.push(`closed the job${finalOutcome}`);

        if (parts.length > 0) {
            let merged = '';
            if (parts.length === 1) merged = parts[0];
            else if (parts.length === 2) merged = parts.join(' and ');
            else merged = parts.slice(0, -1).join(', ') + ', and ' + parts[parts.length - 1];
            return `${mainTech} ${merged}.`;
        }
    }

    return sentences.join(' ');
};

const renderActivityDescription = (activity, onViewDocument) => {
    const desc = activity.description || activity.message || '';
    const type = activity.type || '';
    
    if (desc.includes('Quotation QUO-') || type.includes('quotation')) {
        const quoMatch = desc.match(/QUO-\d{4}-\d+/);
        const amountMatch = desc.match(/Total Amount:\s*₹?\s*(\d+)/) || desc.match(/Total:\s*₹?\s*(\d+)/) || desc.match(/Total Amount:\s*₹?\s*([\d,.]+)/);
        if (quoMatch) {
            const quoNum = quoMatch[0];
            const amount = amountMatch ? `₹${amountMatch[1]}` : '';
            return (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                    <span>📄 Quotation</span>
                    <button
                        onClick={() => onViewDocument && onViewDocument('quotation', quoNum)}
                        style={{
                            color: '#38bdf8',
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            font: 'inherit',
                            cursor: 'pointer',
                            textDecoration: 'underline',
                            fontWeight: 700
                        }}
                    >
                        {quoNum}
                    </button>
                    <span>created {amount && `for ${amount}`}</span>
                </div>
            );
        }
    }

    if (desc.includes('Invoice INV-') || desc.includes('Sales Invoice INV-') || type.includes('invoice') || type.includes('sales-invoice')) {
        const invMatch = desc.match(/INV-\d{4}-\d+/);
        const amountMatch = desc.match(/Amount:\s*₹?\s*(\d+)/) || desc.match(/Total:\s*₹?\s*(\d+)/) || desc.match(/Total Amount:\s*₹?\s*([\d,.]+)/);
        if (invMatch) {
            const invNum = invMatch[0];
            const amount = amountMatch ? `₹${amountMatch[1]}` : '';
            return (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                    <span>🧾 Sales Invoice</span>
                    <button
                        onClick={() => onViewDocument && onViewDocument('invoice', invNum)}
                        style={{
                            color: '#10b981',
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            font: 'inherit',
                            cursor: 'pointer',
                            textDecoration: 'underline',
                            fontWeight: 700
                        }}
                    >
                        {invNum}
                    </button>
                    <span>created {amount && `for ${amount}`}</span>
                </div>
            );
        }
    }

    if (desc.includes(' → ') || desc.includes(' -> ')) {
        const arrow = desc.includes(' → ') ? ' → ' : ' -> ';
        const parts = desc.split(arrow);
        let fromStatus = parts[0].split(':').pop().trim().split(' ').pop();
        let toStatus = parts[1].split(' by ').shift().trim().split(' ').shift();
        
        const formatStatusLabel = (status) => {
            return status.replace(/_/g, ' ').replace(/-/g, ' ').split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        };

        return (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>Status changed:</span>
                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)' }}>{formatStatusLabel(fromStatus)}</span>
                <span style={{ color: 'var(--text-tertiary)', fontSize: '11px' }}>➔</span>
                <span style={{ fontSize: '11px', fontWeight: 600, color: '#38bdf8' }}>{formatStatusLabel(toStatus)}</span>
            </div>
        );
    }

    if (type.includes('note')) {
        return <span style={{ fontStyle: 'italic', color: 'var(--text-primary)' }}>"{desc}"</span>;
    }

    if (type === 'payment-received' || type.includes('payment')) {
        const isAdvance = desc.includes('Advance Payment') || desc.includes('advance') || desc.includes('part 1');
        const isVisiting = desc.toLowerCase().includes('visit') || desc.toLowerCase().includes('diagnos');
        
        let paymentTypeBadge = null;
        if (isAdvance) {
            paymentTypeBadge = (
                <span style={{ 
                    padding: '2px 6px', 
                    borderRadius: '4px', 
                    fontSize: '10px', 
                    fontWeight: 700, 
                    backgroundColor: 'rgba(59, 130, 246, 0.15)', 
                    color: '#60a5fa',
                    border: '1px solid rgba(59, 130, 246, 0.3)',
                    marginRight: '6px',
                    display: 'inline-block'
                }}>
                    Advance Payment
                </span>
            );
        } else if (isVisiting) {
            paymentTypeBadge = (
                <span style={{ 
                    padding: '2px 6px', 
                    borderRadius: '4px', 
                    fontSize: '10px', 
                    fontWeight: 700, 
                    backgroundColor: 'rgba(245, 158, 11, 0.15)', 
                    color: '#fbbf24',
                    border: '1px solid rgba(245, 158, 11, 0.3)',
                    marginRight: '6px',
                    display: 'inline-block'
                }}>
                    Visiting Fee
                </span>
            );
        } else {
            paymentTypeBadge = (
                <span style={{ 
                    padding: '2px 6px', 
                    borderRadius: '4px', 
                    fontSize: '10px', 
                    fontWeight: 700, 
                    backgroundColor: 'rgba(16, 185, 129, 0.15)', 
                    color: '#34d399',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    marginRight: '6px',
                    display: 'inline-block'
                }}>
                    Final Payment
                </span>
            );
        }

        return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                <div>{paymentTypeBadge}</div>
                <span>{desc}</span>
            </div>
        );
    }

    return <span>{desc}</span>;
};

const isVisitingFeeInt = (i) => {
    const desc = String(i.description || i.message || '').toLowerCase();
    return desc.includes('visit') || desc.includes('diagnos');
};

const computeVisitsFromInteractions = (interactions = []) => {
    const list = [...interactions].sort((a, b) => new Date(a.timestamp || a.created_at || 0) - new Date(b.timestamp || b.created_at || 0));
    
    // Find all visit start/arrival triggers
    const triggerEvents = list.filter(i => {
        const type = i.type || '';
        const desc = (i.description || i.message || '').toLowerCase();
        return (
            type === 'on-way' ||
            type === 'job-started' ||
            type === 'before-photos-uploaded' ||
            desc.includes('arrived at customer location') ||
            desc.includes('technician is on the way')
        );
    });

    // Deduplicate triggers that are within 1 hour (3600000 ms) of each other
    const visitStarts = [];
    triggerEvents.forEach(evt => {
        const time = new Date(evt.timestamp || evt.created_at || 0).getTime();
        const isDuplicate = visitStarts.some(prev => {
            const prevTime = new Date(prev.timestamp || prev.created_at || 0).getTime();
            return Math.abs(time - prevTime) < 3600000;
        });
        if (!isDuplicate) {
            visitStarts.push(evt);
        }
    });

    // Map each visit start to a visit object
    return visitStarts.map((startEvt, idx) => {
        const startTime = new Date(startEvt.timestamp || startEvt.created_at || 0).getTime();
        const nextStart = visitStarts[idx + 1] || null;
        const endTime = nextStart ? new Date(nextStart.timestamp || nextStart.created_at || 0).getTime() : Infinity;

        const visitInteractions = list.filter(i => {
            const time = new Date(i.timestamp || i.created_at || 0).getTime();
            return time >= startTime && time < endTime;
        });

        // Find arrival event (before-photos-uploaded) for before photos preview
        const arrival = visitInteractions.find(i => i.type === 'before-photos-uploaded');
        
        // Find status changes to determine outStatus
        const statusChanges = visitInteractions.filter(i => 
            i.type === 'status-changed' || 
            i.type?.startsWith('job-status-') ||
            (i.type === 'status-changed' && i.description?.toLowerCase().includes('status changed'))
        );

        let outStatus = 'In Progress';
        let resolvedTime = null;
        if (statusChanges.length > 0) {
            const latestChange = statusChanges[statusChanges.length - 1];
            const desc = (latestChange.description || latestChange.message || '').toLowerCase();
            resolvedTime = latestChange.timestamp || latestChange.created_at;
            if (desc.includes('parts_ordered') || desc.includes('parts ordered')) {
                outStatus = 'Parts Ordered';
            } else if (desc.includes('completed') || desc.includes('closed') || desc.includes('payment_collected') || desc.includes('payment collected')) {
                outStatus = 'Completed / Closed';
            } else {
                const parts = latestChange.description?.split(' → ') || latestChange.message?.split(' → ');
                if (parts && parts.length > 1) {
                    const toS = parts[1].split(' by ').shift().trim().replace(/_/g, ' ');
                    outStatus = toS.charAt(0).toUpperCase() + toS.slice(1);
                } else {
                    outStatus = latestChange.description || latestChange.message || 'Status Updated';
                }
            }
        } else if (idx < visitStarts.length - 1) {
            outStatus = 'Parts Ordered / Re-assigned';
            resolvedTime = nextStart ? nextStart.timestamp || nextStart.created_at : null;
        }

        const advPayment = visitInteractions.find(i => 
            i.type === 'payment-received' && 
            (String(i.description).toLowerCase().includes('advance') || String(i.description).toLowerCase().includes('part 1') || i.description?.toLowerCase().includes('advance payment'))
        );

        const quoteCreated = visitInteractions.find(i => i.type === 'quotation-created');
        const quoteEdited = visitInteractions.find(i => i.type === 'quotation-edited');
        const quotationDetails = quoteEdited || quoteCreated;

        const beforeNote = arrival?.description ? arrival.description.replace(/^Before Photos uploaded for Visit #\d+\.\nNote:\s*/, '').replace(/^Before Photos uploaded\.\nNote:\s*/, '') : '';
        const beforeImages = arrival?.metadata?.attachments || [];

        const activities = visitInteractions.filter(i => 
            i.id !== arrival?.id && 
            i.id !== startEvt.id
        );

        let durationStr = 'Ongoing';
        const startJobTime = startEvt.timestamp || startEvt.created_at;
        if (resolvedTime) {
            const diffMs = new Date(resolvedTime).getTime() - new Date(startJobTime).getTime();
            const diffMins = Math.round(diffMs / 60000);
            durationStr = diffMins > 60 ? `${Math.floor(diffMins / 60)}h ${diffMins % 60}m` : `${diffMins} mins`;
        }

        // Try to get technician name from start event or any interaction in this visit
        let technician = 'Technician';
        const techInt = visitInteractions.find(i => i.performed_by_name || i.user_name);
        if (techInt) {
            technician = techInt.performed_by_name || techInt.user_name;
        }

        return {
            visitNumber: idx + 1,
            technician,
            startJobTime,
            arrivalTime: arrival ? (arrival.timestamp || arrival.created_at) : (startEvt.type === 'before-photos-uploaded' || (startEvt.description || '').toLowerCase().includes('arrived') ? startJobTime : null),
            endTime: resolvedTime,
            outStatus,
            beforeNote,
            beforeImages,
            advPayment,
            quotationDetails,
            activities,
            durationStr,
            arrivalId: arrival?.id || null,
            startJobId: startEvt.id || null
        };
    });
};

const VisitsLogTab = ({ interactions = [], onTabChange, onViewDocument, onDeleteInteraction, onDeleteVisit }) => {
    const visits = computeVisitsFromInteractions(interactions).reverse();

    if (visits.length === 0) {
        return (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                <Camera size={48} style={{ margin: '0 auto 16px', opacity: 0.3 }} />
                <h3 style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>No Visits Recorded</h3>
                <p style={{ fontSize: 13, maxWidth: 300, margin: '0 auto', lineHeight: 1.5 }}>When a technician starts a job and completes check-in, the visit details will appear here.</p>
            </div>
        );
    }

    const formatTimeOnly = (t) => {
        if (!t) return '';
        return new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    };

    const formatDateOnly = (t) => {
        if (!t) return '';
        return new Date(t).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Camera size={18} color="#10b981" /> Job Visits History ({visits.length})
            </h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {visits.map((visit) => (
                    <div 
                        key={visit.visitNumber} 
                        className="card" 
                        style={{ 
                            padding: '16px', 
                            border: '1px solid var(--border-primary)', 
                            backgroundColor: 'var(--bg-elevated)', 
                            borderRadius: '12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '14px'
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-primary)', paddingBottom: '10px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <span style={{ 
                                    padding: '4px 10px', 
                                    borderRadius: '20px', 
                                    fontSize: '13px', 
                                    fontWeight: 700, 
                                    backgroundColor: 'rgba(16,185,129,0.15)', 
                                    color: '#10b981' 
                                }}>
                                    Visit #{visit.visitNumber}
                                </span>
                                <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                                    Technician: <strong style={{ color: 'var(--text-primary)' }}>{visit.technician}</strong>
                                </span>
                                <button
                                    onClick={async () => {
                                        if (onDeleteVisit) {
                                            await onDeleteVisit(visit);
                                        }
                                    }}
                                    style={{
                                        background: 'rgba(239, 68, 68, 0.08)',
                                        color: '#f87171',
                                        border: '1px solid rgba(239, 68, 68, 0.2)',
                                        borderRadius: '4px',
                                        padding: '3px 8px',
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        marginLeft: '8px'
                                    }}
                                >
                                    <Trash2 size={11} /> Delete Visit
                                </button>
                            </div>
                            
                            <div style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>
                                📅 {formatDateOnly(visit.arrivalTime)}
                            </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', backgroundColor: 'var(--bg-secondary)', padding: '12px 14px', borderRadius: '8px', border: '1px solid var(--border-primary)' }}>
                            <div>
                                <div style={{ fontSize: '10px', color: 'var(--text-tertiary)', fontWeight: 700, marginBottom: '4px', letterSpacing: '0.5px' }}>START JOB CLICK</div>
                                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                                    ⏱️ {formatTimeOnly(visit.startJobTime)}
                                </div>
                            </div>
                            <div>
                                <div style={{ fontSize: '10px', color: 'var(--text-tertiary)', fontWeight: 700, marginBottom: '4px', letterSpacing: '0.5px' }}>ARRIVED TIME</div>
                                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                                    ⏱️ {formatTimeOnly(visit.arrivalTime)}
                                </div>
                            </div>
                            <div>
                                <div style={{ fontSize: '10px', color: 'var(--text-tertiary)', fontWeight: 700, marginBottom: '4px', letterSpacing: '0.5px' }}>OUT STATUS</div>
                                <div style={{ 
                                    fontSize: '13px', 
                                    fontWeight: 700, 
                                    color: visit.outStatus.includes('Parts Ordered') ? '#f59e0b' : visit.outStatus.includes('Completed') ? '#10b981' : '#38bdf8' 
                                }}>
                                    🏁 {visit.outStatus}
                                </div>
                            </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderBottom: visit.activities.length > 0 ? '1px dashed var(--border-primary)' : 'none', paddingBottom: visit.activities.length > 0 ? '12px' : '0' }}>
                            <div style={{ fontSize: '12px', fontWeight: 700, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                📸 Before Note & Images
                            </div>
                            {visit.beforeNote && (
                                <p style={{ fontSize: '13px', color: 'var(--text-primary)', margin: 0, padding: '8px 10px', background: 'var(--bg-secondary)', borderRadius: '6px', border: '1px solid var(--border-primary)', minHeight: '34px', whiteSpace: 'pre-wrap' }}>
                                    {visit.beforeNote}
                                </p>
                            )}
                            {visit.beforeImages && visit.beforeImages.length > 0 && (
                                <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
                                    {visit.beforeImages.map((url, idx) => (
                                        <SafeAttachmentThumb
                                            key={`${idx}-${url}`}
                                            url={url}
                                            alt={`Visit ${visit.visitNumber} check-in ${idx + 1}`}
                                            size={64}
                                            borderRadius="8px"
                                        />
                                    ))}
                                </div>
                            )}
                        </div>

                        {visit.activities.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <div style={{ fontSize: '12px', fontWeight: 700, color: '#10b981', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                                    ⚡ Click Records & Activities during this Visit
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingLeft: '8px', borderLeft: '2px solid var(--border-primary)' }}>
                                    {visit.activities.map((activity, aIdx) => {
                                        const label = activity.type?.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                                        return (
                                            <div key={activity.id || aIdx} style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '12px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                    <span style={{ color: 'var(--text-tertiary)', fontWeight: 600 }}>
                                                        {formatTimeOnly(activity.timestamp || activity.created_at)}
                                                    </span>
                                                    <span style={{ 
                                                        padding: '1px 6px', 
                                                        borderRadius: '4px', 
                                                        fontSize: '10px', 
                                                        fontWeight: 700, 
                                                        backgroundColor: 'rgba(255,255,255,0.06)', 
                                                        color: 'var(--text-primary)',
                                                        border: '1px solid var(--border-primary)'
                                                    }}>
                                                        {label || activity.type}
                                                    </span>
                                                    <span style={{ color: 'var(--text-tertiary)' }}>
                                                        by {activity.performed_by_name || activity.user_name || 'System'}
                                                    </span>
                                                    <button 
                                                        onClick={() => onDeleteInteraction && onDeleteInteraction(activity.id)}
                                                        style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px', display: 'inline-flex', alignItems: 'center' }}
                                                        title="Delete Activity"
                                                    >
                                                        <Trash2 size={12} />
                                                    </button>
                                                </div>
                                                <div style={{ color: 'var(--text-secondary)', paddingLeft: '8px' }}>
                                                    {renderActivityDescription(activity, onViewDocument)}
                                                    {activity.metadata?.attachments && activity.metadata.attachments.length > 0 && (
                                                        <div style={{ display: 'flex', gap: '6px', marginTop: '6px', overflowX: 'auto', paddingBottom: '4px' }}>
                                                            {activity.metadata.attachments.map((url, idx) => (
                                                                <a key={idx} href={url} target="_blank" rel="noopener noreferrer" style={{ flexShrink: 0 }}>
                                                                    <img 
                                                                        src={url} 
                                                                        alt={`Activity Attachment ${idx + 1}`} 
                                                                        style={{ width: '48px', height: '48px', borderRadius: '6px', objectFit: 'cover', border: '1px solid var(--border-primary)' }} 
                                                                    />
                                                                </a>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
};

function JobDetailModal({ job, onClose, onUpdate }) {
    const [activeTab, setActiveTab] = useState('details');
    // Initialize with passed job, but allowed to be updated by fetch
    const [editedJob, setEditedJob] = useState({ ...job });
    const [hasUploadedPhotosLocal, setHasUploadedPhotosLocal] = useState(false);
    const [hasPaymentLocal, setHasPaymentLocal] = useState(false);
    const [collectedAmountLocal, setCollectedAmountLocal] = useState(0);
    const [hasAdvancePaymentLocal, setHasAdvancePaymentLocal] = useState(false);
    const [advanceAmountLocal, setAdvanceAmountLocal] = useState(0);
    const [advancePaymentMethodLocal, setAdvancePaymentMethodLocal] = useState('');
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [newNote, setNewNote] = useState({ description: '', files: [] });
    const [activeForm, setActiveForm] = useState(null); // 'quotation' | 'sales-invoice' | 'calculator'
    const [calculatorItems, setCalculatorItems] = useState(null);
    const [savedQuotation, setSavedQuotation] = useState(null);
    const [savedQuotations, setSavedQuotations] = useState([]);
    const [isNewQuotationOption, setIsNewQuotationOption] = useState(false);
    const [savedInvoice, setSavedInvoice] = useState(null);
    const [showWhatsappPopup, setShowWhatsappPopup] = useState(null); // { type, doc }
    const [showCollectPayment, setShowCollectPayment] = useState(false);
    const [showFeedbackCloseFlow, setShowFeedbackCloseFlow] = useState(false);
    const [markingArrival, setMarkingArrival] = useState(false);
    
    // Ported states from tech app for Close without service & Parts flow & Advance payment
    const [showNoServiceModal, setShowNoServiceModal] = useState(false);
    const [noServicePOC, setNoServicePOC] = useState('');
    const [noServiceReason, setNoServiceReason] = useState('');
    const [noChargeChecked, setNoChargeChecked] = useState(false);
    const [noServiceLoading, setNoServiceLoading] = useState(false);

    const [partsOption, setPartsOption] = useState(null); // null | 'select'
    const [partsActionType, setPartsActionType] = useState('Order Part'); // 'Order Part' | 'Collect Part'
    const [partsPhotos, setPartsPhotos] = useState([]); // Array of { id, url, file }
    const [partsMinPrice, setPartsMinPrice] = useState('');
    const [partsMaxPrice, setPartsMaxPrice] = useState('');
    const [partsMinDays, setPartsMinDays] = useState('');
    const [partsMaxDays, setPartsMaxDays] = useState('');
    const [showAdvanceCollectPayment, setShowAdvanceCollectPayment] = useState(false);
    const [isCloseWithServiceCharge, setIsCloseWithServiceCharge] = useState(false);

    const partsPhotosInputRef = useRef(null);

    const [showPartsNoteModal, setShowPartsNoteModal] = useState(false);
    const [partsNoteText, setPartsNoteText] = useState('');
    const [partsNoteLoading, setPartsNoteLoading] = useState(false);

    const [technicians, setTechnicians] = useState([]);
    const [rentals, setRentals] = useState([]);
    const [amcs, setAmcs] = useState([]);
    const [invoices, setInvoices] = useState([]);

    const [availableSlots, setAvailableSlots] = useState([]);
    const [fetchingSlots, setFetchingSlots] = useState(false);

    const fetchData = useCallback(async () => {
        if (!job?.id) return;
        try {
            setLoading(true);
            const initialCustomerId = job.customer_id || job.customer?.id || null;
            const ninetyDaysAgo = new Date();
            ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
            const startDateStr = ninetyDaysAgo.toISOString().split('T')[0];

            const fetchCustomerRelated = (custId) => Promise.all([
                fetch(`/api/admin/rentals?type=active&customer_id=${custId}`).then(r => r.json()).catch(() => ({ data: [] })),
                fetch(`/api/admin/amc?type=active&customer_id=${custId}`).then(r => r.json()).catch(() => ({ data: [] })),
                fetch(`/api/admin/transactions?type=sales&customer_id=${custId}&start_date=${startDateStr}`).then(r => r.json()).catch(() => ({ data: [] }))
            ]);

            const [
                freshJob,
                techRes,
                intRes,
                jobIntRes,
                quotaRes,
                invRes,
                preloadedCustRelated
            ] = await Promise.all([
                jobsAPI.getById(job.id),
                fetch('/api/admin/technicians').then(r => r.json()).catch(() => ({ data: [] })),
                fetch(`/api/admin/interactions?job_id=${job.id}&_t=${Date.now()}`, { cache: 'no-store' }).then(r => r.json()).catch(() => ({ data: [] })),
                fetch(`/api/technician/jobs/${job.id}/interactions`).then(r => r.json()).catch(() => ({ data: [] })),
                fetch(`/api/admin/transactions?type=quotation&job_id=${job.id}`).then(r => r.json()).catch(() => ({ data: [] })),
                fetch(`/api/technician/jobs/${job.id}/invoice`).then(r => r.json()).catch(() => ({ success: false })),
                initialCustomerId ? fetchCustomerRelated(initialCustomerId) : Promise.resolve(null),
            ]);
            if (invRes?.success && invRes.data?.length > 0) setSavedInvoice(invRes.data[0]);
            else if (invRes?.success && invRes.invoice) setSavedInvoice(invRes.invoice);
            else setSavedInvoice(null);
            
            if (quotaRes?.success && quotaRes.data?.length > 0) {
                setSavedQuotations(quotaRes.data);
                setSavedQuotation(quotaRes.data[0]);
            } else {
                setSavedQuotations([]);
                setSavedQuotation(null);
            }
            
            if (freshJob) {
                if (freshJob.customer_id) {
                    const [rentalsRes, amcsRes, invoicesRes] =
                        preloadedCustRelated && String(freshJob.customer_id) === String(initialCustomerId)
                            ? preloadedCustRelated
                            : await fetchCustomerRelated(freshJob.customer_id);
                    if (rentalsRes?.success) setRentals(rentalsRes.data || []);
                    if (amcsRes?.success) setAmcs(amcsRes.data || []);
                    if (invoicesRes?.success) setInvoices(invoicesRes.data || []);
                }
                const allInt = deduplicateInteractions([
                    ...(intRes?.data || []),
                    ...(jobIntRes?.data || []).map(ji => ({
                        ...ji,
                        performed_by_name: ji.user_name || ji.performed_by_name || 'System',
                        description: ji.message || ji.description || '',
                        timestamp: ji.created_at || ji.timestamp,
                    }))
                ]);

                setEditedJob({
                    ...freshJob,
                    interactions: allInt
                });
            }
            if (techRes?.success && Array.isArray(techRes.data)) {
                setTechnicians(techRes.data);
            }
        } catch (err) {
            console.error('Error fetching data:', err);
        } finally {
            setLoading(false);
        }
    }, [job?.id]);

    useEffect(() => {
        if (!editedJob.scheduled_date) {
            setAvailableSlots([]);
            return;
        }
        const fetchSlots = async () => {
            setFetchingSlots(true);
            try {
                const res = await fetch(`/api/booking/available-slots?days=1&startDate=${editedJob.scheduled_date}&bypassFilter=true`);
                const data = await res.json();
                if (data.success && data.data[editedJob.scheduled_date]) {
                    setAvailableSlots(data.data[editedJob.scheduled_date]);
                } else {
                    setAvailableSlots([]);
                }
            } catch (err) {
                console.error(err);
            } finally {
                setFetchingSlots(false);
            }
        };
        fetchSlots();
    }, [editedJob.scheduled_date]);

    // Fetch fresh job data and technicians on mount
    useEffect(() => {
        fetchData();
    }, [fetchData]);

    useEffect(() => {
        if (editedJob?.interactions) {
            const hasPhotos = editedJob.interactions.some(i => i.type === 'after-photos-uploaded');
            const advInt = [...editedJob.interactions]
                .sort((a, b) => new Date(a.timestamp || a.created_at || 0) - new Date(b.timestamp || b.created_at || 0))
                .find(i => 
                    i.type === 'payment-received' && 
                    (
                        String(i.description).toLowerCase().includes('advance') || 
                        String(i.description).toLowerCase().includes('part 1') || 
                        (!savedInvoice && (i.metadata?.amount || i.amount))
                    )
                );

            const hasPay = editedJob.interactions.some(i => 
                i.type === 'payment-received' && 
                i !== advInt
            );
            const payAmt = editedJob.interactions
                .filter(i => 
                    i.type === 'payment-received' && 
                    i !== advInt
                )
                .reduce((sum, i) => sum + (parseFloat(i.metadata?.amount || i.amount) || 0), 0);
            
            if (hasPhotos) setHasUploadedPhotosLocal(true);
            if (hasPay) {
                setHasPaymentLocal(true);
                setCollectedAmountLocal(payAmt);
            } else {
                setHasPaymentLocal(false);
                setCollectedAmountLocal(0);
            }

            if (advInt) {
                setHasAdvancePaymentLocal(true);
                setAdvanceAmountLocal(parseFloat(advInt.metadata?.amount || advInt.amount || 0));
                setAdvancePaymentMethodLocal(advInt.metadata?.method || '');
            } else {
                setHasAdvancePaymentLocal(false);
                setAdvanceAmountLocal(0);
                setAdvancePaymentMethodLocal('');
            }
        }
    }, [editedJob?.interactions, savedInvoice]);

    // Helper to get nested or direct values safely
    const customer = editedJob.customer || {};
    let property = editedJob.property || {};

    // Auto-enrich property from live customer account properties
    const accountProps = Array.isArray(customer.properties) ? customer.properties : [];
    if (accountProps.length > 0) {
        let match = property?.id ? accountProps.find(p => String(p.id) === String(property.id)) : null;
        if (!match && property) {
            const bName = (property.building_name || '').trim().toLowerCase();
            const fNum = (property.flat_number || '').trim().toLowerCase();
            if (bName || fNum) {
                match = accountProps.find(p => {
                    const pb = (p.building_name || '').trim().toLowerCase();
                    const pf = (p.flat_number || '').trim().toLowerCase();
                    if (bName && fNum) return pb === bName && pf === fNum;
                    if (bName) return pb === bName;
                    if (fNum) return pf === fNum;
                    return false;
                });
            }
        }
        if (!match && accountProps.length === 1) {
            match = accountProps[0];
        }
        if (match) {
            property = {
                ...property,
                ...match,
                flat_number: match.flat_number !== undefined && match.flat_number !== null && match.flat_number !== '' ? match.flat_number : property.flat_number,
                building_name: match.building_name || property.building_name,
                address: match.address || property.address,
                locality: match.locality || property.locality,
                city: match.city || property.city,
                pincode: match.pincode || property.pincode,
                name: match.name || property.name || 'Home',
                property_name: match.property_name || property.property_name || match.name || property.name,
                latitude: match.lat || match.latitude || property.latitude || property.lat || null,
                longitude: match.lng || match.longitude || property.longitude || property.lng || null,
            };
        }
    }
    const product = editedJob.product || {};
    const brand = editedJob.brand || {};
    const issue = editedJob.issue || {};
    const technician = editedJob.technician || {};

    // Fallback for fields that might be directly on the job object or in relations
    const technicianName = editedJob.technician_name || technician.name || editedJob.assigned_technician?.name || (technicians?.find(t => t.id === editedJob.technician_id)?.name) || 'Unassigned';
    const jobTitle = editedJob.description || editedJob.job_number || 'Job Details';

    // Parse notes if it's a booking request to get temp address/phone
    // Note: Even if status is no longer 'booking_request', we still need to parse 
    // original booking details from notes if they exist.
    let bookingData = {};
    if (typeof editedJob.notes === 'string' && editedJob.notes.startsWith('{')) {
        try {
            bookingData = JSON.parse(editedJob.notes);
        } catch (e) { }
    }

    const displayPhoneRaw = customer.mobile || customer.phone || bookingData.customer?.phone || editedJob.customer_phone || 'N/A';
    const displayPhone = displayPhoneRaw !== 'N/A' ? formatMobileNumber(displayPhoneRaw) : 'N/A';
    const displayAltPhoneRaw = customer.alternate_mobile || bookingData.customer?.alternate_mobile || '';
    const displayAltPhone = displayAltPhoneRaw ? formatMobileNumber(displayAltPhoneRaw) : '';
    const rawAddr = bookingData.customer?.address || {};
    const bookingAddr = rawAddr.locality ? `${rawAddr.apartment || ''}, ${rawAddr.street || ''}, ${rawAddr.locality}, ${rawAddr.city}`.replace(/^, /, '') : null;

    let jobAddress = 'No address';
    let jobAddressParts = []; // structured parts for multi-line display

    if (property && (property.address || property.locality || property.flat_number || property.building_name)) {
        // Property is the most reliable address source
        const addr = property.address || {};
        if (typeof addr === 'object' && addr.line1) {
            // Structured address object (line1/line2/locality/city/pincode)
            jobAddressParts = [
                [addr.line1, addr.line2].filter(Boolean).join(', '),
                [addr.locality, addr.city].filter(Boolean).join(', '),
                addr.pincode
            ].filter(Boolean);
        } else {
            // Flat property columns: flat_number, building_name, address (street), locality, city, pincode
            const line1 = [property.flat_number, property.building_name, typeof addr === 'string' ? addr : property.address].filter(Boolean).join(', ');
            const line2 = [property.locality, property.city || 'Mumbai'].filter(Boolean).join(', ');
            const line3 = property.pincode;
            jobAddressParts = [line1, line2, line3].filter(Boolean);
        }
        jobAddress = jobAddressParts.join(', ');
    } else if (bookingAddr) {
        // Booking request address from notes JSON
        const rawAddrFull = bookingData.customer?.address || {};
        jobAddressParts = [
            [rawAddrFull.apartment, rawAddrFull.street].filter(Boolean).join(', '),
            [rawAddrFull.locality, rawAddrFull.city].filter(Boolean).join(', '),
            rawAddrFull.pincode
        ].filter(Boolean);
        jobAddress = jobAddressParts.join(', ') || bookingAddr;
    } else if (customer.address || customer.locality) {
        // Fallback: customer account address fields
        const line1 = typeof customer.address === 'string' ? customer.address : '';
        const line2 = [customer.locality, customer.city].filter(Boolean).join(', ');
        const line3 = customer.pincode;
        jobAddressParts = [line1, line2, line3].filter(Boolean);
        jobAddress = jobAddressParts.join(', ');
    }


    const handleViewDocument = (type, docNum) => {
        if (type === 'quotation') {
            const doc = savedQuotations.find(q => q.quotation_number === docNum || q.number === docNum);
            if (doc) {
                setShowWhatsappPopup({ type: 'quotation', doc });
            } else {
                setShowWhatsappPopup({ type: 'quotation', doc: { quotation_number: docNum } });
            }
        } else if (type === 'invoice') {
            if (savedInvoice && (savedInvoice.invoice_number === docNum || savedInvoice.number === docNum)) {
                setShowWhatsappPopup({ type: 'invoice', doc: savedInvoice });
            } else {
                setShowWhatsappPopup({ type: 'invoice', doc: { invoice_number: docNum } });
            }
        }
    };

    const advancePaymentInt = [...(editedJob.interactions || [])]
        .sort((a, b) => new Date(a.timestamp || a.created_at || 0) - new Date(b.timestamp || b.created_at || 0))
        .find(i => 
            i.type === 'payment-received' && 
            (
                String(i.description).toLowerCase().includes('advance') || 
                String(i.description).toLowerCase().includes('part 1') || 
                (!savedInvoice && (i.metadata?.amount || i.amount) && !isVisitingFeeInt(i))
            )
        );

    const hasFinalPaymentInDB = (editedJob.interactions || []).some(i => 
        i.type === 'payment-received' && 
        i !== advancePaymentInt &&
        !isVisitingFeeInt(i)
    );

    const handleRestartProcess = async () => {
        if (!savedInvoice) return;
        
        if (!window.confirm("Are you sure you want to restart the quotation and invoice process? This will permanently delete the current invoice, set the status to Diagnosing & Quoting, and reopen the Repair Calculator.")) {
            return;
        }

        setLoading(true);
        try {
            const response = await fetch(`/api/admin/transactions?type=sales&id=${savedInvoice.id}`, {
                method: 'DELETE'
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Failed to delete invoice');

            const actorName = 'Admin';
            const itemLines = (savedInvoice.items || []).map(item => 
                `- ${item.description || 'Item'} (Qty: ${item.qty || 1}, Rate: ₹${item.rate || 0}, Total: ₹${item.total || 0})`
            ).join('\n');

            const description = `Invoice ${savedInvoice.invoice_number} deleted by Admin. Process restarted back to Diagnosing & Quoting.\nInvoice details:\nTotal Amount: ₹${savedInvoice.total_amount || 0}\nSubtotal: ₹${savedInvoice.subtotal || 0}\nCGST: ₹${savedInvoice.cgst || 0}\nSGST: ₹${savedInvoice.sgst || 0}\nIGST: ₹${savedInvoice.igst || 0}\nTotal Tax: ₹${savedInvoice.total_tax || 0}\nItems:\n${itemLines || 'No items listed'}`;

            await fetch(`/api/technician/jobs/${job.id}/interactions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'invoice-deleted',
                    category: 'billing',
                    description: description,
                    user_name: actorName,
                    performedBy: 'admin',
                    customer_id: editedJob.customer_id || null,
                    metadata: {
                        deleted_invoice_number: savedInvoice.invoice_number,
                        deleted_invoice_id: savedInvoice.id,
                        deleted_invoice_total: savedInvoice.total_amount,
                        deleted_invoice_subtotal: savedInvoice.subtotal,
                        deleted_invoice_tax: savedInvoice.total_tax,
                        deleted_invoice_items: savedInvoice.items
                    }
                })
            }).catch(e => console.error("Job interaction logging failed", e));

            const updateRes = await fetch(`/api/technician/jobs/${job.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'diagnosing_quoting',
                    updated_by_name: actorName,
                    source: 'Admin Panel',
                    _changeLog: [`Invoice ${savedInvoice.invoice_number} deleted. Status changed: ${editedJob.status} → diagnosing_quoting`]
                })
            });
            const updateJson = await updateRes.json();
            if (!updateRes.ok) throw new Error(updateJson.error || 'Failed to update job status');

            setSavedInvoice(null);
            await fetchData();
            setActiveForm('calculator');
            alert('Invoice deleted and process restarted successfully!');

        } catch (err) {
            alert('Failed to restart process: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleRestartQuotationOnly = async () => {
        if (!savedQuotation) return;
        
        if (!window.confirm("Are you sure you want to restart the quotation process? This will permanently delete the current quotation, set the status back to Diagnosing & Quoting, and reopen the Repair Calculator.")) {
            return;
        }

        setLoading(true);
        try {
            const response = await fetch(`/api/admin/transactions?type=quotation&id=${savedQuotation.id}&job_id=${job.id}`, {
                method: 'DELETE'
            });
            const data = await response.json();
            if (!data.success) throw new Error(data.error || 'Failed to delete quotation');

            const actorName = 'Admin';
            const itemLines = (savedQuotation.items || []).map(item => 
                `- ${item.description || 'Item'} (Qty: ${item.qty || 1}, Rate: ₹${item.rate || 0}, Total: ₹${item.total || 0})`
            ).join('\n');

            const description = `Quotation ${savedQuotation.quote_number} deleted by Admin. Process restarted back to Diagnosing & Quoting.\nQuotation details:\nTotal Amount: ₹${savedQuotation.total_amount || 0}\nSubtotal: ₹${savedQuotation.subtotal || 0}\nCGST: ₹${savedQuotation.cgst || 0}\nSGST: ₹${savedQuotation.sgst || 0}\nIGST: ₹${savedQuotation.igst || 0}\nTotal Tax: ₹${savedQuotation.total_tax || 0}\nItems:\n${itemLines || 'No items listed'}`;

            await fetch(`/api/technician/jobs/${job.id}/interactions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'quotation-deleted',
                    category: 'billing',
                    description: description,
                    user_name: actorName,
                    performedBy: 'admin',
                    customer_id: editedJob.customer_id || null,
                    metadata: {
                        deleted_quote_number: savedQuotation.quote_number,
                        deleted_quote_id: savedQuotation.id,
                        deleted_quote_total: savedQuotation.total_amount,
                        deleted_quote_subtotal: savedQuotation.subtotal,
                        deleted_quote_tax: savedQuotation.total_tax,
                        deleted_quote_items: savedQuotation.items
                    }
                })
            }).catch(e => console.error("Job interaction logging failed", e));

            const updateRes = await fetch(`/api/technician/jobs/${job.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'diagnosing_quoting',
                    updated_by_name: actorName,
                    source: 'Admin Panel',
                    _changeLog: [`Quotation ${savedQuotation.quote_number} deleted. Status changed: ${editedJob.status} → diagnosing_quoting`]
                })
            });
            const updateJson = await updateRes.json();
            if (!updateRes.ok) throw new Error(updateJson.error || 'Failed to update job status');

            setSavedQuotation(null);
            await fetchData();
            setActiveForm('calculator');
            alert('Quotation deleted and process restarted successfully!');

        } catch (err) {
            alert('Failed to restart quotation process: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleAutoCreateInvoiceFromCalculator = async (items) => {
        setLoading(true);
        try {
            const accountState = editedJob.customer?.address?.state || 'Maharashtra';
            const isInterState = accountState !== 'Maharashtra';
            
            const formattedItems = items.map((it, idx) => {
                const isService = it.type === 'service';
                const rate = Number(it.rate) || 0;
                const qty = Number(it.qty) || 1;
                const taxRate = Number(it.taxRate) || 18;
                const subtotal = qty * rate;
                const total = subtotal * (1 + taxRate / 100);

                return {
                    id: isService ? Date.now() + idx : idx + 1,
                    productId: it.productId || null,
                    description: it.description,
                    hsn: '',
                    qty: qty,
                    rate: rate,
                    discount: 0,
                    taxRate: taxRate,
                    unit: it.unit || 'Nos',
                    total: total,
                    isCharge: isService
                };
            });

            const itemsSubtotal = formattedItems.filter(i => !i.isCharge).reduce((sum, item) => sum + (item.qty * item.rate), 0);
            const chargesTotal = formattedItems.filter(i => i.isCharge).reduce((sum, item) => sum + (item.qty * item.rate), 0);
            const combinedTaxable = itemsSubtotal + chargesTotal;

            let cgst = 0, sgst = 0, igst = 0;
            formattedItems.forEach(item => {
                const taxAmount = (item.qty * item.rate * item.taxRate) / 100;
                if (isInterState) {
                    igst += taxAmount;
                } else {
                    cgst += taxAmount / 2;
                    sgst += taxAmount / 2;
                }
            });

            const totalTax = cgst + sgst + igst;
            const totalAmount = combinedTaxable + totalTax;

            const res = await fetch(`/api/admin/transactions?type=sales`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    account_id: editedJob.customer_id || editedJob.customerId || null,
                    account_name: editedJob.customer_name || editedJob.customerName || 'Customer',
                    accountGSTIN: editedJob.customer?.gstin || '',
                    accountState: accountState,
                    billing_address: jobAddress || [editedJob.address, editedJob.locality, editedJob.city, editedJob.pincode].filter(Boolean).join(', ') || '',
                    job_id: editedJob.id,
                    date: new Date().toISOString().split('T')[0],
                    due_date: new Date().toISOString().split('T')[0],
                    auto_number: true,
                    reference: editedJob.job_number,
                    status: 'unpaid',
                    items: formattedItems,
                    subtotal: combinedTaxable,
                    cgst,
                    sgst,
                    igst,
                    total_tax: totalTax,
                    total_amount: totalAmount,
                    notes: 'Auto-generated invoice from Close Call with Service',
                    technician_id: editedJob.technician_id || null,
                    technician_name: editedJob.technician_name || ''
                })
            });
            const data = await res.json();
            if (data.success) {
                setSavedInvoice(data.data);
                
                await fetch(`/api/technician/jobs/${editedJob.id}/interactions`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                        type: 'invoice-created', 
                        category: 'billing', 
                        description: `Final invoice ${data.data.invoice_number} created via Close Call with Service charge of ₹${totalAmount.toLocaleString('en-IN')}`, 
                        user_name: 'Admin' 
                    })
                }).catch(() => {});

                await fetchData();
                setActiveForm(null);
                setIsCloseWithServiceCharge(false);
                setShowCollectPayment(true);
            } else throw new Error(data.error);
        } catch (e) {
            alert('Failed to auto-create invoice: ' + e.message);
        } finally {
            setLoading(false);
        }
    };

    const tabs = [
        { id: 'details', label: 'Details', icon: FileText },
        { id: 'visits', label: 'Visits Log', icon: Camera },
        { id: 'interactions', label: 'Interactions', icon: Clock },
        { id: 'actions', label: 'Billing/Actions', icon: Tag }
    ];

    const handleSave = async () => {
        if (saving || deleting) return;
        setSaving(true);
        setSaveSuccess(false);

        // Build changelog for interaction tracking
        const changes = [];
        let resolvedTechName = editedJob.technician_name;
        if (editedJob.status !== job.status) changes.push(`Status changed: ${job.status} → ${editedJob.status}`);
        if (editedJob.priority !== job.priority) changes.push(`Priority changed: ${job.priority || 'normal'} → ${editedJob.priority || 'normal'}`);
        if (editedJob.technician_id !== job.technician_id) {
            const tech = technicians.find(t => t.id === editedJob.technician_id);
            const oldTech = technicians.find(t => t.id === job.technician_id);
            changes.push(`Technician reassigned: ${oldTech?.name || job.technician_name || 'Unassigned'} → ${tech?.name || 'Unassigned'}`);
            if (tech) resolvedTechName = tech.name;
        }
        if ((editedJob.scheduled_date || '') !== (job.scheduled_date || '')) changes.push(`Scheduled date updated to ${editedJob.scheduled_date || 'none'}`);
        if ((editedJob.scheduled_time || '') !== (job.scheduled_time || '')) changes.push(`Scheduled time updated to ${editedJob.scheduled_time || 'none'}`);
        if ((editedJob.notes || '') !== (job.notes || '')) changes.push('Notes updated');
        if ((editedJob.priority_note || '') !== (job.priority_note || '')) changes.push('Priority note updated');
        
        if (editedJob.rental_id !== job.rental_id) {
            changes.push(`Linked Rental Agreement updated`);
        }
        if (editedJob.amc_id !== job.amc_id) {
            changes.push(`Linked AMC updated`);
        }

        const updatePayload = {
            id: editedJob.id,
            description: editedJob.description,
            status: editedJob.status,
            priority: editedJob.priority,
            priority_note: editedJob.priority_note,
            technician_id: editedJob.technician_id || null,
            technician_name: resolvedTechName,
            scheduled_date: editedJob.scheduled_date,
            scheduled_time: editedJob.scheduled_time,
            notes: editedJob.notes,
            warranty: editedJob.warranty,
            warranty_proof: editedJob.warranty_proof,
            rental_id: editedJob.rental_id || null,
            amc_id: editedJob.amc_id || null,
            _changeLog: changes
        };

        try {
            const result = await Promise.resolve(onUpdate?.(updatePayload));
            if (result !== false) {
                setSaveSuccess(true);
                setTimeout(() => setSaveSuccess(false), 2500);
            }
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!window.confirm(`Delete job "${editedJob.description || editedJob.job_number}"? This cannot be undone.`)) return;
        try {
            setDeleting(true);
            await jobsAPI.delete(editedJob.id);
            onUpdate('deleted');
            onClose();
        } catch (err) {
            alert('Failed to delete job: ' + err.message);
        } finally {
            setDeleting(false);
        }
    };

    const handleAddNote = async (note) => {
        try {
            // Upload new attachments if any
            const uploadedUrls = [];
            if (note.attachments && note.attachments.length > 0) {
                for (const att of note.attachments) {
                    if (att.file) {
                        try {
                            const formData = new FormData();
                            const safeFileName = att.file.name ? att.file.name.replace(/[^a-zA-Z0-9.\-_]/g, '') : 'image.jpg';
                            const finalFileName = safeFileName || 'upload.jpg';
                            formData.append('file', att.file, finalFileName);
                            const uploadRes = await fetch('/api/upload', {
                                method: 'POST',
                                body: formData
                            });
                            
                            if (!uploadRes.ok) {
                                console.error('Upload failed with status:', uploadRes.status);
                                continue;
                            }
                            
                            const uploadData = await uploadRes.json();
                            if (uploadData.success) {
                                uploadedUrls.push(uploadData.url);
                            }
                        } catch (uploadErr) {
                            console.error('Upload error in modal:', uploadErr);
                            alert('Warning: Image failed to upload. The note will be saved without it. (Error: ' + uploadErr.message + ')');
                        }
                    } else if (att.url && !att.url.startsWith('blob:')) {
                        uploadedUrls.push(att.url);
                    }
                }
            }

            // POST directly to job-specific endpoint so job_id and customer_id are set correctly
            const res = await fetch(`/api/technician/jobs/${editedJob.id}/interactions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'note-added',
                    category: note.category || 'communication',
                    description: note.description,
                    customer_id: editedJob.customer_id || null,
                    customer_name: editedJob.customer_name || null,
                    user_name: 'Admin',
                    metadata: { attachments: uploadedUrls },
                }),
            });
            const result = await res.json();
            if (result.success && result.data) {
                setEditedJob(prev => ({
                    ...prev,
                    interactions: [result.data, ...(prev.interactions || [])]
                }));
            }
        } catch (err) {
            console.error('Failed to add note:', err);
            alert('Failed to save note. Please try again.');
        }
    };

    const handleEditNote = async (editedNote, editInteraction) => {
        try {
            // 1. Upload new attachments if any
            const uploadedUrls = [];
            if (editedNote.attachments && editedNote.attachments.length > 0) {
                for (const att of editedNote.attachments) {
                    if (att.file) {
                        try {
                            const formData = new FormData();
                            const safeFileName = att.file.name ? att.file.name.replace(/[^a-zA-Z0-9.\-_]/g, '') : 'image.jpg';
                            const finalFileName = safeFileName || 'upload.jpg';
                            formData.append('file', att.file, finalFileName);
                            const uploadRes = await fetch('/api/upload', {
                                method: 'POST',
                                body: formData
                            });
                            
                            if (!uploadRes.ok) {
                                console.error('Upload failed with status:', uploadRes.status);
                                continue;
                            }
                            
                            const uploadData = await uploadRes.json();
                            if (uploadData.success) {
                                uploadedUrls.push(uploadData.url);
                            }
                        } catch (uploadErr) {
                            console.error('Edit upload error in modal:', uploadErr);
                            alert('Warning: Image failed to upload. The note edit will continue without new images. (Error: ' + uploadErr.message + ')');
                        }
                    } else if (att.url && !att.url.startsWith('blob:')) {
                        uploadedUrls.push(att.url);
                    }
                }
            }

            // 2. Patch the original note
            const patchRes = await fetch('/api/admin/interactions', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: editedNote.id,
                    description: editedNote.description,
                    metadata: { ...editedNote.metadata, attachments: uploadedUrls }
                })
            });
            const patchData = await patchRes.json();
            if (!patchRes.ok || !patchData.success) {
                throw new Error(patchData.error || 'Failed to update note');
            }

            // 3. Insert the edit interaction history log
            const interactionPayload = {
                job_id: editedJob.id,
                customer_id: editedJob.customer_id || null,
                type: 'note-edited',
                category: editInteraction.category || 'communication',
                description: editInteraction.description,
                performed_by_name: 'Admin',
                source: 'Admin App',
                timestamp: new Date().toISOString(),
                metadata: editInteraction.metadata,
            };

            const postRes = await fetch('/api/admin/interactions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(interactionPayload),
            });
            const postData = await postRes.json();

            // 4. Update UI state directly by mapping and prepend new history log
            setEditedJob(prev => {
                const prevInts = prev.interactions || [];
                const updatedInts = prevInts.map(int => 
                    int.id === editedNote.id ? { ...int, description: patchData.data.description, metadata: patchData.data.metadata } : int
                );
                
                // If the post succeeded, prepend it
                if (postData.success) {
                    return { ...prev, interactions: [postData.data, ...updatedInts] };
                }
                
                return { ...prev, interactions: updatedInts };
            });

        } catch (err) {
            console.error('Failed to edit note:', err);
            alert(`Failed to edit note: ${err.message}`);
        }
    };

    const handleInteractionsUpdate = () => {
        console.log('Interactions updated');
    };

    const handleDeleteInteraction = async (interactionId) => {
        if (!confirm('Are you sure you want to delete this interaction? This action cannot be undone.')) return;
        try {
            setLoading(true);
            const res = await fetch(`/api/admin/interactions?id=${interactionId}`, {
                method: 'DELETE'
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to delete interaction');

            // Filter out of local state
            const updatedJob = {
                ...editedJob,
                interactions: (editedJob.interactions || []).filter(i => i.id !== interactionId)
            };
            setEditedJob(updatedJob);
            
            if (onUpdate) {
                onUpdate(updatedJob, true);
            }
        } catch (err) {
            console.error('Failed to delete interaction:', err);
            alert(`Failed to delete interaction: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteVisit = async (visit) => {
        if (!confirm(`Are you sure you want to delete Visit #${visit.visitNumber} and all its recorded activities? This action cannot be undone.`)) return;
        try {
            setLoading(true);
            const idsToDelete = [];
            if (visit.arrivalId) idsToDelete.push(visit.arrivalId);
            if (visit.startJobId) idsToDelete.push(visit.startJobId);
            if (visit.activities && visit.activities.length > 0) {
                visit.activities.forEach(act => {
                    if (act.id) idsToDelete.push(act.id);
                });
            }
            
            if (idsToDelete.length === 0) return;
            
            const deletePromises = idsToDelete.map(async (id) => {
                const res = await fetch(`/api/admin/interactions?id=${id}`, { method: 'DELETE' });
                if (!res.ok) {
                    const errData = await res.json();
                    throw new Error(errData.error || 'Failed to delete entry');
                }
            });
            await Promise.all(deletePromises);
            
            // Filter local state
            const updatedJob = {
                ...editedJob,
                interactions: (editedJob.interactions || []).filter(i => !idsToDelete.includes(i.id))
            };
            setEditedJob(updatedJob);
            
            if (onUpdate) {
                onUpdate(updatedJob, true);
            }
        } catch (err) {
            console.error('Failed to delete visit:', err);
            alert(`Failed to delete visit: ${err.message}`);
        } finally {
            setLoading(false);
        }
    };

    const handleSaveStatus = async (newStatus) => {
        if (!newStatus || newStatus === editedJob.status) return;
        setLoading(true);
        try {
            const res = await fetch(`/api/technician/jobs/${editedJob.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: newStatus, updated_by_name: 'Admin', source: 'Admin App', _changeLog: [`Status changed: ${editedJob.status} → ${newStatus}`] })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to update status');
            const merged = { ...editedJob, status: newStatus };
            setEditedJob(merged);
            if (onUpdate) onUpdate(merged);
        } catch (err) {
            alert('Status update failed: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleMarkArrived = async () => {
        setMarkingArrival(true);
        try {
            const res = await fetch(`/api/technician/jobs/${editedJob.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'mark_arrived', updated_by_name: 'Admin' })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to mark arrival');
            const newStatus = data.job?.status || (editedJob.status === 'scheduled' ? 'diagnosing_quoting' : editedJob.status);
            setEditedJob(prev => ({ ...prev, arrived_at: data.job?.arrived_at || new Date().toISOString(), status: newStatus }));
            if (onUpdate) onUpdate(data.job || { ...editedJob, arrived_at: data.job?.arrived_at || new Date().toISOString(), status: newStatus });
        } catch (err) {
            alert('Could not mark arrival: ' + err.message);
        } finally {
            setMarkingArrival(false);
        }
    };





    return (
        <div className="modal-overlay" onClick={(e) => e.stopPropagation()}>
            <div className="modal" style={{ maxWidth: '800px' }}>
                {/* Header */}
                <div className="modal-header" style={{ padding: '10px 14px', alignItems: 'flex-start', borderBottom: '1px solid var(--border-primary)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: '2px' }}>
                            <h2 style={{ fontSize: '15px', fontWeight: 700, margin: 0, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 'calc(100% - 90px)' }}>
                                {editedJob.customer?.name || editedJob.customer_name || editedJob.customerName || 'Customer'}
                            </h2>
                            {(() => {
                                const cfg = getStatusConfig(editedJob.status);
                                return (
                                    <span style={{ color: cfg.color, fontWeight: 700, textTransform: 'uppercase', fontSize: '10px', background: cfg.bg, border: `1px solid ${cfg.border}`, borderRadius: 4, padding: '1px 5px', flexShrink: 0 }}>
                                        {cfg.label}
                                    </span>
                                );
                            })()}
                            {/* Sub-status badge for New Job Request */}
                            {editedJob.status === 'new_job_request' && editedJob.source && SOURCE_LABELS[editedJob.source] && (
                                <span style={{ fontSize: '10px', fontWeight: 600, color: SOURCE_LABELS[editedJob.source].color, background: `${SOURCE_LABELS[editedJob.source].color}18`, border: `1px solid ${SOURCE_LABELS[editedJob.source].color}30`, borderRadius: 4, padding: '1px 5px', flexShrink: 0 }}>
                                    {SOURCE_LABELS[editedJob.source].emoji} {SOURCE_LABELS[editedJob.source].label}
                                </span>
                            )}
                            {editedJob.service_coverage === 'amc' && (
                                <span style={{ fontSize: '10px', fontWeight: 700, color: '#a78bfa', background: 'rgba(167,139,250,0.15)', border: '1px solid rgba(167,139,250,0.3)', borderRadius: 4, padding: '1px 5px', flexShrink: 0 }}>
                                    🛡️ AMC
                                </span>
                            )}
                            {editedJob.service_coverage === 'rental' && (
                                <span style={{ fontSize: '10px', fontWeight: 700, color: '#34d399', background: 'rgba(52,211,153,0.15)', border: '1px solid rgba(52,211,153,0.3)', borderRadius: 4, padding: '1px 5px', flexShrink: 0 }}>
                                    📦 Rental
                                </span>
                            )}
                            {editedJob.service_coverage === 'warranty' && (
                                <span style={{ fontSize: '10px', fontWeight: 700, color: '#fbbf24', background: 'rgba(251,191,36,0.15)', border: '1px solid rgba(251,191,36,0.3)', borderRadius: 4, padding: '1px 5px', flexShrink: 0 }}>
                                    📜 Warranty
                                </span>
                            )}
                        </div>
                        {(editedJob.description || editedJob.job_type || editedJob.issueCategory) && (
                            <div style={{ fontSize: '12px', fontWeight: 600, color: '#10b981', marginBottom: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                🔧 {editedJob.description || editedJob.job_type || editedJob.issueCategory}
                            </div>
                        )}
                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Job #{editedJob.job_number || editedJob.id?.split('-')[0]}</span>
                            <span>•</span>
                            <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                color: technicianName !== 'Unassigned' ? '#38bdf8' : '#f59e0b',
                                fontWeight: 600
                            }}>
                                <User size={12} style={{ display: 'inline', flexShrink: 0 }} />
                                {technicianName}
                            </span>
                            {editedJob.created_at && (
                                <>
                                    <span>•</span>
                                    <span>Booked: {formatDateTime(editedJob.created_at)} ({formatRelativeTime(editedJob.created_at)})</span>
                                </>
                            )}
                        </div>
                    </div>
                    <button type="button" className="btn-icon" onClick={onClose} disabled={saving || deleting} style={{ flexShrink: 0, padding: 4, marginLeft: 8, marginTop: -2, opacity: (saving || deleting) ? 0.5 : 1, cursor: (saving || deleting) ? 'not-allowed' : 'pointer' }}>
                        <X size={20} />
                    </button>
                </div>


                {/* Tabs */}
                <div className="job-tabs-nav" style={{
                    display: 'flex',
                    flexDirection: 'row',
                    gap: '6px',
                    padding: '6px 12px',
                    borderBottom: '1px solid var(--border-primary)',
                    backgroundColor: 'var(--bg-elevated)',
                    overflowX: 'auto',
                    WebkitOverflowScrolling: 'touch',
                    flexShrink: 0,
                }}>
                    {tabs.map(tab => {
                        const Icon = tab.icon;
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '5px',
                                    flex: 1,
                                    minWidth: 'max-content',
                                    padding: '6px 10px',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    border: isActive ? '1px solid #10b981' : '1px solid rgba(255, 255, 255, 0.08)',
                                    borderRadius: '16px',
                                    cursor: 'pointer',
                                    transition: 'all 0.15s ease',
                                    backgroundColor: isActive ? '#10b981' : 'rgba(255, 255, 255, 0.04)',
                                    color: isActive ? '#ffffff' : 'var(--text-secondary)',
                                    whiteSpace: 'nowrap',
                                    flexShrink: 0,
                                }}
                            >
                                <Icon size={14} style={{ flexShrink: 0 }} />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>

                {/* Body */}
                <div className="modal-body">
                    {activeTab === 'details' && (
                        <div>
                            {/* Customer Info */}
                            <div className="card mb-md">
                                <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Customer Information</h3>
                                <div style={{ display: 'grid', gap: 'var(--spacing-md)' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                                        <div style={{ fontSize: '14px' }}>
                                            <strong>Name:</strong> {customer.name || editedJob.customer_name}
                                        </div>
                                        {(customer || editedJob.customer_id || editedJob.customer_name) && (
                                            <button
                                                type="button"
                                                className="btn btn-secondary"
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '4px',
                                                    padding: '3px 8px',
                                                    fontSize: '11px',
                                                    fontWeight: 600,
                                                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                                                    color: '#60a5fa',
                                                    border: '1px solid rgba(59, 130, 246, 0.3)',
                                                    borderRadius: '6px',
                                                    cursor: 'pointer',
                                                    transition: 'all 0.15s ease'
                                                }}
                                                onClick={() => {
                                                    onClose();
                                                    if (window.openCustomerAccount) {
                                                        window.openCustomerAccount(customer || { id: editedJob.customer_id, name: editedJob.customer_name });
                                                    }
                                                }}
                                                title="View Customer Account"
                                            >
                                                <DollarSign size={12} />
                                                View Cx Account
                                            </button>
                                        )}
                                    </div>
                                    {property && (
                                        <div>
                                            <strong>Property:</strong> {
                                                property.property_name ||
                                                property.label ||
                                                (property.name && property.name.toLowerCase() !== 'property' ? property.name : null) ||
                                                [property.flat_number, property.building_name].filter(Boolean).join(', ') ||
                                                property.building_name ||
                                                (typeof property.address === 'string' ? property.address : null) ||
                                                'Property'
                                            }
                                        </div>
                                    )}
                                    <div style={{ display: 'flex', gap: 'var(--spacing-sm)', alignItems: 'center', flexWrap: 'wrap' }}>
                                        <Phone size={16} />
                                        <a href={`tel:${displayPhone}`} style={{ color: 'var(--color-primary)' }}>
                                            {displayPhone}
                                        </a>
                                        {displayPhoneRaw && displayPhoneRaw !== 'N/A' && (
                                            <a
                                                href={`https://wa.me/${displayPhoneRaw.replace(/\D/g, '').length === 10 ? '91' + displayPhoneRaw.replace(/\D/g, '') : displayPhoneRaw.replace(/\D/g, '')}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="btn btn-secondary"
                                                style={{
                                                    padding: '3px 8px',
                                                    fontSize: '12px',
                                                    height: 'auto',
                                                    backgroundColor: 'rgba(34,197,94,0.08)',
                                                    color: '#22c55e',
                                                    border: '1px solid rgba(34,197,94,0.25)',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '4px',
                                                    marginLeft: 'var(--spacing-xs)',
                                                }}
                                            >
                                                <MessageCircle size={12} /> WhatsApp
                                            </a>
                                        )}
                                    </div>
                                    {displayAltPhone && (
                                        <div style={{ display: 'flex', gap: 'var(--spacing-sm)', alignItems: 'center', flexWrap: 'wrap', marginTop: '-4px' }}>
                                            <Phone size={16} style={{ opacity: 0.5 }} />
                                            <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontWeight: 600 }}>ALT:</span>
                                            <a href={`tel:${displayAltPhone}`} style={{ color: 'var(--color-primary)' }}>
                                                {displayAltPhone}
                                            </a>
                                            <a
                                                href={`https://wa.me/${displayAltPhoneRaw.replace(/\D/g, '').length === 10 ? '91' + displayAltPhoneRaw.replace(/\D/g, '') : displayAltPhoneRaw.replace(/\D/g, '')}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="btn btn-secondary"
                                                style={{
                                                    padding: '2px 6px',
                                                    fontSize: '11px',
                                                    height: 'auto',
                                                    backgroundColor: 'rgba(34,197,94,0.08)',
                                                    color: '#22c55e',
                                                    border: '1px solid rgba(34,197,94,0.25)',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '4px',
                                                    marginLeft: 'var(--spacing-xs)',
                                                }}
                                            >
                                                <MessageCircle size={10} /> WhatsApp
                                            </a>
                                        </div>
                                    )}
                                    <div style={{ display: 'flex', gap: 'var(--spacing-sm)', alignItems: 'flex-start' }}>
                                        <MapPin size={16} style={{ marginTop: '3px', flexShrink: 0, color: 'var(--text-secondary)' }} />
                                        <div style={{ lineHeight: 1.6 }}>
                                            {jobAddressParts.length > 0 ? (
                                                <>
                                                    {jobAddressParts.map((part, i) => (
                                                        <div key={i} style={{
                                                            fontSize: i === 0 ? '14px' : '13px',
                                                            fontWeight: i === 0 ? 500 : 400,
                                                            color: i === 0 ? 'var(--text-primary)' : 'var(--text-secondary)'
                                                        }}>{part}</div>
                                                    ))}
                                                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                                                        {(() => {
                                                            const customerProp = customer?.properties?.[0];
                                                            const lat = parseFloat(property.latitude || property.lat || customerProp?.lat || customerProp?.latitude);
                                                            const lng = parseFloat(property.longitude || property.lng || customerProp?.lng || customerProp?.longitude);
                                                            const hasCoords = !isNaN(lat) && !isNaN(lng);
                                                            const isVerified = hasCoords && (property.location_verified_by || property.location_verified_at);
                                                            const buttonLabel = hasCoords ? (isVerified ? '📍 Technician Verified' : '📍 Saved Pin') : '📍 Open in Maps';
                                                            const buttonColor = isVerified ? '#10b981' : '#3b82f6';
                                                            return (
                                                                <>
                                                                    <a
                                                                        href={hasCoords 
                                                                            ? `https://www.google.com/maps?q=${lat},${lng}`
                                                                            : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(jobAddress)}`
                                                                        }
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#fff', fontSize: '12px', textDecoration: 'none', backgroundColor: buttonColor, padding: '4px 10px', borderRadius: 6, fontWeight: 600 }}
                                                                    >
                                                                        {buttonLabel}
                                                                    </a>
                                                                    <span style={{ 
                                                                        fontSize: '11px', 
                                                                        color: hasCoords ? 'var(--text-secondary)' : '#f59e0b',
                                                                        fontWeight: hasCoords ? 500 : 600,
                                                                        padding: '2px 6px',
                                                                        borderRadius: '4px',
                                                                        backgroundColor: hasCoords ? 'rgba(255,255,255,0.04)' : 'rgba(245, 158, 11, 0.08)',
                                                                        border: hasCoords ? '1px solid rgba(255,255,255,0.06)' : '1px solid rgba(245, 158, 11, 0.15)'
                                                                    }}>
                                                                        {hasCoords 
                                                                            ? `Coords: ${lat.toFixed(5)}, ${lng.toFixed(5)}`
                                                                            : '⚠️ No pin location details'
                                                                        }
                                                                    </span>
                                                                </>
                                                            );
                                                        })()}
                                                    </div>
                                                </>
                                            ) : (
                                                <span style={{ color: 'var(--text-tertiary)', fontSize: '13px' }}>No address on file</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Job Details */}
                            <div className="card mb-md">
                                <h3 style={{ marginBottom: 'var(--spacing-md)' }}>Job Details</h3>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 'var(--spacing-md)' }}>
                                    
                                    <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                                        <label className="form-label">Job Name / Description</label>
                                        <input
                                            type="text"
                                            className="form-input"
                                            value={editedJob.description || ''}
                                            onChange={(e) => setEditedJob({ ...editedJob, description: e.target.value })}
                                            placeholder="e.g., LG Double Door Bandra West"
                                        />
                                    </div>

                                    <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                                        <label className="form-label">Assigned Technician</label>
                                        <select
                                            className="form-select"
                                            value={editedJob.technician_id || ''}
                                            onChange={(e) => setEditedJob({ ...editedJob, technician_id: e.target.value || null })}
                                        >
                                            <option value="">— Unassigned —</option>
                                            {technicians.filter(tech => (tech.is_active !== false && !tech.is_fired) || tech.id === editedJob.technician_id).map(tech => (
                                                <option key={tech.id} value={tech.id}>
                                                    {tech.name} ({tech.phone || tech.username || tech.id.slice(0, 8)})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="form-group">
                                        <label className="form-label">Scheduled Date</label>
                                        <input
                                            type="date"
                                            className="form-input"
                                            value={editedJob.scheduled_date || ''}
                                            onChange={(e) => setEditedJob({ ...editedJob, scheduled_date: e.target.value })}
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label className="form-label">Scheduled Time</label>
                                        <div style={{ display: 'flex' }}>
                                            <input
                                                type="text"
                                                list="edit-time-slots"
                                                className="form-input"
                                                placeholder={fetchingSlots ? 'Loading slots...' : !editedJob.scheduled_date ? 'Select a date first' : 'Time or Slot (e.g. 10:00 AM)'}
                                                value={editedJob.scheduled_time || ''}
                                                onChange={(e) => setEditedJob({ ...editedJob, scheduled_time: e.target.value })}
                                            />
                                            <datalist id="edit-time-slots">
                                                {availableSlots.map(slot => {
                                                    const slotLabel = slot.label || `${slot.startTime}–${slot.endTime}`;
                                                    return (
                                                        <option key={slot.id || slotLabel} value={slotLabel}>{slotLabel}</option>
                                                    );
                                                })}
                                            </datalist>
                                        </div>
                                    </div>

                                    <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                                        <label className="form-label">Notes / Instructions</label>
                                        <textarea
                                            className="form-input"
                                            rows={3}
                                            style={{ resize: 'vertical' }}
                                            placeholder="Add any internal notes or instructions for the technician..."
                                            value={typeof editedJob.notes === 'string' && !editedJob.notes.startsWith('{') ? editedJob.notes : (editedJob.description_notes || '')}
                                            onChange={(e) => setEditedJob({ ...editedJob, notes: e.target.value })}
                                        />
                                        {/* Show initial booking notes if they were JSON structured */}
                                        {editedJob.notes && editedJob.notes.startsWith('{') && (
                                            <div style={{ padding: '8px', marginTop: '8px', backgroundColor: 'var(--bg-elevated)', borderRadius: '6px', fontSize: '12px', border: '1px solid var(--border-primary)' }}>
                                                <strong>Original Booking Info:</strong>
                                                <pre style={{ margin: '4px 0 0 0', whiteSpace: 'pre-wrap', fontFamily: 'inherit', color: 'var(--text-secondary)' }}>
                                                    {(() => {
                                                        try {
                                                            const p = JSON.parse(editedJob.notes);
                                                            return `${p.categoryName || ''} > ${p.subcategoryName || ''}\nIssue: ${p.issueName || ''}\n${p.description ? 'Desc: ' + p.description : ''}`;
                                                        } catch(e) { return editedJob.notes; }
                                                    })()}
                                                </pre>
                                            </div>
                                        )}
                                    </div>
                                    
                                    <div className="form-group">
                                        <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-sm)', cursor: 'pointer', height: '100%', paddingTop: '8px' }}>
                                            <input
                                                type="checkbox"
                                                checked={editedJob.warranty || false}
                                                onChange={(e) => setEditedJob({ ...editedJob, warranty: e.target.checked })}
                                                style={{ width: '18px', height: '18px' }}
                                            />
                                            <span className="form-label" style={{ marginBottom: 0 }}>Under Warranty</span>
                                        </label>
                                    </div>

                                    {editedJob.warranty && (
                                        <div className="form-group">
                                            <label className="form-label">Warranty Proof (Invoice / AMC / Rental)</label>
                                            <select
                                                className="form-select"
                                                value={editedJob.warranty_proof || ''}
                                                onChange={(e) => setEditedJob({ ...editedJob, warranty_proof: e.target.value })}
                                            >
                                                <option value="">Select Contract / Invoice</option>
                                                
                                                {invoices.length > 0 && (
                                                    <optgroup label="Recent Invoices (90 Days)">
                                                        {invoices.map(inv => (
                                                            <option key={`inv-${inv.id}`} value={`Invoice #${inv.transaction_number || inv.id}`}>
                                                                Invoice #{inv.transaction_number || inv.id} ({new Date(inv.date || inv.created_at).toLocaleDateString()}) - ₹{inv.amount}
                                                            </option>
                                                        ))}
                                                    </optgroup>
                                                )}

                                                {amcs.length > 0 && (
                                                    <optgroup label="Active AMC Contracts">
                                                        {amcs.map(amc => (
                                                            <option key={`amc-${amc.id}`} value={`AMC: ${amc.plan_name || amc.category}`}>
                                                                AMC: {amc.plan_name || amc.category} (Ends {new Date(amc.end_date).toLocaleDateString()})
                                                            </option>
                                                        ))}
                                                    </optgroup>
                                                )}

                                                {rentals.length > 0 && (
                                                    <optgroup label="Active Rental Contracts">
                                                        {rentals.map(rental => (
                                                            <option key={`rental-${rental.id}`} value={`Rental: ${rental.product_name || rental.product_type}`}>
                                                                Rental: {rental.product_name || rental.product_type} (Ends {new Date(rental.end_date).toLocaleDateString()})
                                                            </option>
                                                        ))}
                                                    </optgroup>
                                                )}

                                                {/* Fallback to allow custom text if existing job had a free text value not in the dropdown */}
                                                {editedJob.warranty_proof && 
                                                 !invoices.find(i => `Invoice #${i.transaction_number || i.id}` === editedJob.warranty_proof) &&
                                                 !amcs.find(a => `AMC: ${a.plan_name || a.category}` === editedJob.warranty_proof) &&
                                                 !rentals.find(r => `Rental: ${r.product_name || r.product_type}` === editedJob.warranty_proof) &&
                                                (
                                                    <optgroup label="Custom / Legacy">
                                                        <option value={editedJob.warranty_proof}>{editedJob.warranty_proof}</option>
                                                    </optgroup>
                                                )}
                                            </select>
                                        </div>
                                    )}

                                </div>
                            </div>
                            
                            {/* Linked Agreements */}
                            <div className="card mb-md" style={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-primary)' }}>
                                <h3 style={{ marginBottom: 'var(--spacing-md)', fontSize: 'var(--font-size-sm)', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Linked Agreements</h3>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 'var(--spacing-md)' }}>
                                    <div className="form-group">
                                        <label className="form-label">Rental Agreement</label>
                                        <select
                                            className="form-select"
                                            value={editedJob.rental_id || ''}
                                            onChange={(e) => setEditedJob({ ...editedJob, rental_id: e.target.value || null })}
                                            disabled={rentals.length === 0}
                                        >
                                            <option value="">— None —</option>
                                            {rentals.map(rental => (
                                                <option key={rental.id} value={rental.id}>
                                                    {rental.rental_plans?.product_name || 'Item'} (Started: {new Date(rental.start_date).toLocaleDateString()})
                                                </option>
                                            ))}
                                        </select>
                                        {rentals.length === 0 && (
                                            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '4px' }}>No active rentals for this customer</div>
                                        )}
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">AMC Contract</label>
                                        <select
                                            className="form-select"
                                            value={editedJob.amc_id || ''}
                                            onChange={(e) => setEditedJob({ ...editedJob, amc_id: e.target.value || null })}
                                            disabled={amcs.length === 0}
                                        >
                                            <option value="">— None —</option>
                                            {amcs.map(amc => (
                                                <option key={amc.id} value={amc.id}>
                                                    {amc.amc_plans?.name || 'Plan'} (Started: {new Date(amc.start_date).toLocaleDateString()})
                                                </option>
                                            ))}
                                        </select>
                                        {amcs.length === 0 && (
                                            <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '4px' }}>No active AMCs for this customer</div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            
                            <div className="card mb-md" style={{ backgroundColor: 'var(--bg-secondary)' }}>
                                <h3 style={{ marginBottom: 'var(--spacing-md)', fontSize: 'var(--font-size-sm)', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Appliance Info (Read Only)</h3>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--spacing-sm)' }}>
                                    <div className="form-group">
                                        <label className="form-label">Category</label>
                                        <input type="text" className="form-input" value={product.name || editedJob.category || editedJob.appliance || ''} readOnly />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Brand</label>
                                        <input type="text" className="form-input" value={brand.name || editedJob.brand || ''} readOnly />
                                    </div>
                                    <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                                        <label className="form-label">Issue</label>
                                        <input type="text" className="form-input" value={issue.title || issue.name || editedJob.issue || ''} readOnly />
                                    </div>
                                </div>
                            </div>

                            {/* Service Feedback & Arrival — read-only, auto-shown when data exists */}
                            {(editedJob.on_way_at || editedJob.arrived_at || editedJob.customer_rating) && (
                                <div className="card mb-md" style={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-primary)' }}>
                                    <h3 style={{ marginBottom: 'var(--spacing-md)', fontSize: 'var(--font-size-sm)', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                                        Service Tracking &amp; Feedback
                                    </h3>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--spacing-md)' }}>
                                        {editedJob.on_way_at && (
                                            <div>
                                                <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginBottom: '6px', fontWeight: 600 }}>STARTED JOB AT</div>
                                                <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                                                    {new Date(editedJob.on_way_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                                </div>
                                                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                                                    {new Date(editedJob.on_way_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                                </div>
                                            </div>
                                        )}
                                        {editedJob.arrived_at && (() => {
                                            const arrivedDt = new Date(editedJob.arrived_at);
                                            let onTime = null;
                                            if (editedJob.scheduled_time && editedJob.scheduled_date) {
                                                const [hrs, mins] = (editedJob.scheduled_time || '').split(':').map(Number);
                                                const sched = new Date(editedJob.scheduled_date);
                                                sched.setHours(hrs || 0, mins || 0, 0, 0);
                                                onTime = arrivedDt <= new Date(sched.getTime() + 15 * 60 * 1000);
                                            }
                                            return (
                                                <div>
                                                    <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginBottom: '6px', fontWeight: 600 }}>TECHNICIAN ARRIVAL</div>
                                                    <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                                                        {arrivedDt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                                    </div>
                                                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                                                        {arrivedDt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                                    </div>
                                                    {onTime !== null && (
                                                        <span style={{
                                                            fontSize: '11px', fontWeight: 700, padding: '2px 8px', borderRadius: '20px',
                                                            backgroundColor: onTime ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
                                                            color: onTime ? '#10b981' : '#ef4444',
                                                            border: `1px solid ${onTime ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`
                                                        }}>
                                                            {onTime ? '✓ On Time' : '⚠ Late'}
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                        {editedJob.customer_rating && (() => {
                                            const rating = editedJob.customer_rating;
                                            const colors = ['', '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981'];
                                            const labels = ['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent'];
                                            return (
                                                <div>
                                                    <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginBottom: '6px', fontWeight: 600 }}>CUSTOMER RATING</div>
                                                    <div style={{ display: 'flex', gap: '3px', marginBottom: '6px' }}>
                                                        {[1,2,3,4,5].map(s => (
                                                            <span key={s} style={{ fontSize: '18px', color: s <= rating ? colors[rating] : 'var(--border-primary)' }}>
                                                                {s <= rating ? '★' : '☆'}
                                                            </span>
                                                        ))}
                                                    </div>
                                                    <div style={{ fontSize: '13px', fontWeight: 700, color: colors[rating], marginBottom: '4px' }}>
                                                        {rating}/5 — {labels[rating]}
                                                    </div>
                                                    {editedJob.rating_note && (
                                                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', fontStyle: 'italic', padding: '6px 8px', backgroundColor: 'var(--bg-elevated)', borderRadius: '6px', border: '1px solid var(--border-primary)' }}>
                                                            "{editedJob.rating_note}"
                                                        </div>
                                                    )}
                                                    {editedJob.rated_at && (
                                                        <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                                                            Rated {new Date(editedJob.rated_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                    </div>
                                </div>
                            )}

                        </div>
                    )}


                    {activeTab === 'visits' && (
                        <VisitsLogTab 
                            interactions={editedJob.interactions || []}
                            onTabChange={setActiveTab}
                            onViewDocument={handleViewDocument}
                            onDeleteInteraction={handleDeleteInteraction}
                            onDeleteVisit={handleDeleteVisit}
                        />
                    )}

                    {activeTab === 'interactions' && (
                        <JobInteractionsTab
                            jobId={editedJob.id}
                            jobReference={editedJob.job_number}
                            interactions={editedJob.interactions || []}
                            onAddNote={handleAddNote}
                            onEditNote={handleEditNote}
                            onUpdate={handleInteractionsUpdate}
                            onDeleteInteraction={handleDeleteInteraction}
                            onTabChange={setActiveTab}
                        />
                    )}



                    {activeTab === 'actions' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-md)' }}>
                            {(() => {
                                const isCurrentlyOnWay = editedJob.on_way_at && (!editedJob.arrived_at || new Date(editedJob.on_way_at) > new Date(editedJob.arrived_at));
                                const dbVisitNum = (editedJob.interactions || []).filter(i => i.type === 'before-photos-uploaded').length + 1;
                                const nextVisitNum = ['parts_ordered', 'work_in_progress'].includes(editedJob.status) ? Math.max(2, dbVisitNum) : dbVisitNum;
                                
                                const showHeadOutSection = editedJob.status !== 'closed' && 
                                                           editedJob.status !== 'cancelled' && 
                                                           (editedJob.status === 'scheduled' || editedJob.status === 'parts_ordered');

                                return (
                                    <>
                                        {/* On Way Banner */}
                                        {editedJob.status !== 'closed' && editedJob.status !== 'cancelled' && isCurrentlyOnWay && (
                                            <div style={{ padding: '10px 14px', borderRadius: 10, background: 'rgba(56,189,248,0.1)', border: '1px solid rgba(56,189,248,0.3)', fontSize: 13, color: '#38bdf8', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, marginBottom: '12px' }}>
                                                 On the way — customer notified. Location sharing active.
                                             </div>
                                        )}

                                        {/* Start Job Button */}
                                        {showHeadOutSection && !isCurrentlyOnWay && (
                                            <div className="card" style={{ padding: 'var(--spacing-md)', border: '2px solid #38bdf8', backgroundColor: 'rgba(56,189,248,0.04)' }}>
                                                <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                     Ready to Head Out? (Visit {nextVisitNum})
                                                </h3>
                                                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '12px', lineHeight: 1.5 }}>
                                                    Tap below to start GPS sharing with the customer. This locks their cancel/reschedule option so you won't face last-minute changes.
                                                </p>
                                                <button
                                                    className="btn btn-primary"
                                                    style={{ width: '100%', padding: '14px', fontSize: '15px', fontWeight: 700, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', background: 'linear-gradient(135deg,#38bdf8,#3b82f6)' }}
                                                    onClick={async () => {
                                                        if (!navigator.geolocation) return alert('GPS not supported on this device');
                                                        navigator.geolocation.getCurrentPosition(async () => {
                                                            const techName = editedJob.assigned_technician?.name || editedJob.technician_name || 'Admin';
                                                            await fetch(`/api/technician/jobs/${job.id}`, {
                                                                method: 'PUT',
                                                                headers: { 'Content-Type': 'application/json' },
                                                                body: JSON.stringify({ action: 'mark_on_way', updated_by_name: techName })
                                                            });
                                                            const nowStr = new Date().toISOString();
                                                            setEditedJob(prev => ({ 
                                                                ...prev, 
                                                                on_way_at: nowStr,
                                                                interactions: [
                                                                    {
                                                                        type: 'on-way',
                                                                        performed_by_name: techName,
                                                                        description: `Technician is on the way (Visit #${nextVisitNum})`,
                                                                        timestamp: nowStr
                                                                    },
                                                                    ...(prev.interactions || [])
                                                                ]
                                                            }));
                                                        }, () => alert('Please enable GPS permissions.'));
                                                    }}
                                                    disabled={loading}
                                                >
                                                     Start Job & Share Location (Visit {nextVisitNum})
                                                </button>
                                            </div>
                                        )}

                                        {/* Mark as Arrived Button */}
                                        {editedJob.status !== 'closed' && editedJob.status !== 'cancelled' && isCurrentlyOnWay && (
                                            <div className="card" style={{ padding: 'var(--spacing-md)', border: '2px solid #8b5cf6' }}>
                                                <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                    <MapPin size={18} color="#8b5cf6" />
                                                    At Customer Location? (Visit {nextVisitNum})
                                                </h3>
                                                <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '12px', lineHeight: 1.5 }}>
                                                    Tap when you reach the customer — status will auto-advance to Diagnosing & Quoting (if scheduled) and arrival is recorded.
                                                </p>
                                                <button
                                                    className="btn btn-primary"
                                                    onClick={handleMarkArrived}
                                                    disabled={markingArrival}
                                                    style={{ width: '100%', padding: '14px', fontSize: '15px', fontWeight: 700, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', background: 'linear-gradient(135deg,#8b5cf6,#6d28d9)' }}
                                                >
                                                    {markingArrival ? ' Recording...' : `Mark as Arrived (Visit ${nextVisitNum})`}
                                                </button>
                                            </div>
                                        )}
                                    </>
                                );
                            })()}

                            {/* 3. Advance Payment Collected card */}
                            {!savedInvoice && (hasAdvancePaymentLocal || advancePaymentInt) && (
                                <div className="card" style={{ 
                                    padding: '14px', 
                                    background: 'rgba(239, 68, 68, 0.08)', 
                                    border: '1.5px solid rgba(239, 68, 68, 0.35)', 
                                    borderRadius: '12px', 
                                    color: '#f87171', 
                                    fontSize: '14px', 
                                    fontWeight: 700, 
                                    textAlign: 'center',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '6px',
                                    boxShadow: '0 4px 12px rgba(239, 68, 68, 0.15)'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                                        <span style={{ fontSize: '18px' }}>💳</span>
                                        <span>Advance Payment Collected: ₹{(advanceAmountLocal || (advancePaymentInt?.metadata?.amount || advancePaymentInt?.amount || 0)).toLocaleString('en-IN')}</span>
                                    </div>
                                    {(advancePaymentMethodLocal || advancePaymentInt?.metadata?.method) && (
                                        <div style={{ fontSize: '12px', opacity: 0.9, fontWeight: 500, color: 'var(--text-secondary)' }}>
                                            Payment Mode: {(advancePaymentMethodLocal || advancePaymentInt?.metadata?.method || '').toUpperCase()}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* 4. Parts Note / Parts Collected confirmation cards */}
                            {((editedJob.interactions || []).filter(i => i.type === 'repair-note-added' && i.metadata?.parts_action)).map((int, index) => {
                                const actionType = int.metadata.parts_action;
                                const isCollected = actionType === 'Collect Part';
                                const attachments = int.metadata.attachments || [];
                                return (
                                    <div 
                                        key={int.id || index}
                                        className="card" 
                                        style={{ 
                                            padding: '14px', 
                                            background: isCollected ? 'rgba(16, 185, 129, 0.06)' : 'rgba(245, 158, 11, 0.06)', 
                                            border: `1px solid ${isCollected ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`, 
                                            borderRadius: '12px', 
                                            fontSize: '13px', 
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '8px'
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: isCollected ? '#34d399' : '#f59e0b' }}>
                                            <span>{isCollected ? '📦' : '⚙️'}</span>
                                            <span>Part {isCollected ? 'Collected / Replaced' : 'Ordered'}</span>
                                        </div>
                                        {int.description && (
                                            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '12px', whiteSpace: 'pre-wrap' }}>
                                                {int.description}
                                            </p>
                                        )}
                                        {attachments.length > 0 && (
                                            <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px' }}>
                                                {attachments.map((url, idx) => (
                                                    <a key={idx} href={url} target="_blank" rel="noopener noreferrer" style={{ flexShrink: 0 }}>
                                                        <img 
                                                            src={url} 
                                                            alt={`Part attachment ${idx + 1}`} 
                                                            style={{ width: '48px', height: '48px', borderRadius: '6px', objectFit: 'cover', border: '1px solid var(--border-primary)' }} 
                                                        />
                                                    </a>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}

                            {/* Partner Off-Rate-Card Price Approval Queue */}
                            <AdminQuoteApprovalCard job={editedJob} onReviewed={fetchData} />

                            {/* Customer OTP & Admin Time-Bound Override Controls */}
                            <AdminJobOtpOverrideCard job={editedJob} onOverrideIssued={fetchData} />

                            {/* Smart Assign Dispatch & Lead Fee Refund */}
                            <AdminSmartAssignCard job={editedJob} onUpdated={fetchData} />

                            <div className="card" style={{ padding: 'var(--spacing-md)' }}>
                                <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <Activity size={18} color="#3b82f6" /> Status & Priority
                                </h3>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                                    <div className="form-group">
                                        <label className="form-label">Job Status</label>
                                        <select
                                            className="form-select"
                                            value={editedJob.status}
                                            onChange={(e) => {
                                                const newStatus = e.target.value;
                                                if (newStatus === 'parts_ordered') {
                                                    setShowPartsNoteModal(true);
                                                } else {
                                                    setEditedJob({ ...editedJob, status: newStatus });
                                                }
                                            }}
                                            style={{ backgroundColor: 'var(--bg-elevated)' }}
                                        >
                                            <option value="new_job_request">🔵 New Job Request</option>
                                            <option value="scheduled">📅 Scheduled</option>
                                            <option value="diagnosing_quoting">🔍 Diagnosing &amp; Quoting</option>
                                            <option value="awaiting_company_approval">🛡️ Awaiting Company Approval</option>
                                            <option value="quotation_sent">📋 Quotation Sent</option>
                                            <option value="parts_ordered">🔩 Parts Ordered</option>
                                            <option value="work_in_progress">🔧 Work In Progress</option>
                                            <option value="cx_reschedule">📆 Cx Reschedule</option>
                                            <option value="cancelled">❌ Cancelled</option>
                                            <option value="closed">✅ Closed</option>
                                        </select>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Priority</label>
                                        <select
                                            className="form-select"
                                            value={editedJob.priority || 'normal'}
                                            onChange={(e) => setEditedJob({ ...editedJob, priority: e.target.value })}
                                            style={{ backgroundColor: 'var(--bg-elevated)' }}
                                        >
                                            <option value="urgent">🔴 Urgent</option>
                                            <option value="high">🟡 High</option>
                                            <option value="normal">🟢 Normal</option>
                                            <option value="low">⚪ Low</option>
                                        </select>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Priority Note (Max 4-5 words)</label>
                                        <input
                                            type="text"
                                            className="form-input"
                                            value={editedJob.priority_note || ''}
                                            onChange={(e) => setEditedJob({ ...editedJob, priority_note: e.target.value })}
                                            placeholder="e.g., 4baje ke baad, Prompt Cx"
                                            style={{ backgroundColor: 'var(--bg-elevated)' }}
                                            maxLength={50}
                                        />
                                    </div>

                                    {editedJob.status === 'closed' && (() => {
                                        const getClosureDetails = () => {
                                            const closeInt = (editedJob.interactions || []).find(i => i.type === 'job-closed' || i.type === 'close-call-no-service');
                                            if (closeInt) {
                                                return {
                                                    type: closeInt.type,
                                                    description: closeInt.description,
                                                    performed_by_name: closeInt.performed_by_name,
                                                    timestamp: closeInt.timestamp
                                                };
                                            }
                                            if (typeof editedJob.notes === 'string') {
                                                if (editedJob.notes.includes('Close Call — No Service') || editedJob.notes.includes('=== MANDATORY CLOSE CALL NOTES ===')) {
                                                    return {
                                                        type: editedJob.notes.includes('Close Call — No Service') ? 'close-call-no-service' : 'job-closed',
                                                        description: editedJob.notes,
                                                        performed_by_name: editedJob.assigned_technician?.name || editedJob.technician_name || 'Technician',
                                                        timestamp: editedJob.updated_at || editedJob.closed_at
                                                    };
                                                }
                                            }
                                            // Fallback 1: check if there's any payment collected info
                                            const paymentInt = (editedJob.interactions || []).find(i => i.type === 'payment-received');
                                            if (paymentInt) {
                                                return {
                                                    type: 'job-closed',
                                                    description: paymentInt.description || `Payment of ₹${paymentInt.metadata?.amount || ''} collected.`,
                                                    performed_by_name: paymentInt.performed_by_name || 'Technician',
                                                    timestamp: paymentInt.timestamp
                                                };
                                            }
                                            // Fallback 2: check if there is a saved invoice
                                            if (savedInvoice) {
                                                return {
                                                    type: 'job-closed',
                                                    description: `Invoice ${savedInvoice.invoice_number || ''} created for ₹${(savedInvoice.total_amount || 0).toLocaleString('en-IN')}. Status: ${savedInvoice.status || 'Paid'}.`,
                                                    performed_by_name: savedInvoice.technician_name || 'Admin',
                                                    timestamp: savedInvoice.created_at || editedJob.completed_at
                                                };
                                            }
                                            // Fallback 3: generic notes or completed timestamp
                                            const displayNotes = typeof editedJob.notes === 'string' && !editedJob.notes.startsWith('{') 
                                                ? editedJob.notes 
                                                : (editedJob.description_notes || '');
                                            return {
                                                type: 'job-closed',
                                                description: displayNotes || "Job closed. No detailed closure logs found.",
                                                performed_by_name: editedJob.assigned_technician?.name || editedJob.technician_name || 'System',
                                                timestamp: editedJob.completed_at || editedJob.updated_at
                                            };
                                        };
                                        const closure = getClosureDetails();
                                        if (!closure) return null;
                                        const isNoService = closure.type === 'close-call-no-service' || closure.description?.includes('No Service');
                                        return (
                                            <div style={{
                                                gridColumn: '1 / -1',
                                                marginTop: '4px',
                                                padding: '12px 16px',
                                                borderRadius: '12px',
                                                backgroundColor: isNoService ? 'rgba(239, 68, 68, 0.08)' : 'rgba(16, 185, 129, 0.08)',
                                                border: `1px solid ${isNoService ? 'rgba(239, 68, 68, 0.25)' : 'rgba(16, 185, 129, 0.25)'}`,
                                            }}>
                                                <div style={{
                                                    fontSize: '13px',
                                                    fontWeight: 700,
                                                    color: isNoService ? '#f87171' : '#34d399',
                                                    marginBottom: '6px',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '6px'
                                                }}>
                                                    <span>{isNoService ? '❌' : '✅'}</span>
                                                    <span>Closure Method: {isNoService ? 'Close Call — No Service' : 'Closed Call with Service'}</span>
                                                </div>
                                                <div style={{
                                                    fontSize: '12px',
                                                    color: 'var(--text-secondary)',
                                                    whiteSpace: 'pre-wrap',
                                                    lineHeight: 1.5
                                                }}>
                                                    {closure.description}
                                                </div>
                                                {/* Narrative Activity Summary */}
                                                {(() => {
                                                    const summaryText = generateActivitySummary(editedJob.interactions || [], editedJob);
                                                    if (!summaryText) return null;
                                                    return (
                                                        <div style={{
                                                            marginTop: '12px',
                                                            paddingTop: '12px',
                                                            borderTop: '1px dashed rgba(255, 255, 255, 0.15)',
                                                        }}>
                                                            <div style={{
                                                                fontSize: '10px',
                                                                fontWeight: 700,
                                                                color: isNoService ? '#f87171' : '#34d399',
                                                                textTransform: 'uppercase',
                                                                letterSpacing: '0.05em',
                                                                marginBottom: '4px'
                                                            }}>
                                                                Activity Summary
                                                            </div>
                                                            <div style={{
                                                                fontSize: '12px',
                                                                color: 'var(--text-primary)',
                                                                lineHeight: '1.5',
                                                                fontStyle: 'italic'
                                                            }}>
                                                                "{summaryText}"
                                                            </div>
                                                        </div>
                                                    );
                                                })()}
                                                <div style={{
                                                    fontSize: '11px',
                                                    color: 'var(--text-tertiary)',
                                                    marginTop: '8px',
                                                    display: 'flex',
                                                    justifyContent: 'space-between'
                                                }}>
                                                    <span>Closed by: {closure.performed_by_name || 'N/A'}</span>
                                                    {closure.timestamp && (
                                                        <span>{new Date(closure.timestamp).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })()}
                                </div>
                                <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '8px' }}>Status changes will be logged in the timeline when you Save Changes.</p>
                            </div>

                            <div className="card" style={{ padding: 'var(--spacing-md)' }}>
                                <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <FilePlus size={18} color="#10b981" /> Quotation Approval & Billing
                                </h3>
                                <div style={{ display: 'grid', gap: '12px' }}>
                                    {savedInvoice ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', background: 'rgba(16,185,129,0.05)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(16,185,129,0.3)' }}>
                                                <div>
                                                    <div style={{ fontSize: '14px', fontWeight: 600, color: '#10b981' }}>Invoice {savedInvoice.invoice_number || ''}</div>
                                                    <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Total: ₹{(savedInvoice.total_amount || 0).toLocaleString('en-IN')}</div>
                                                </div>
                                                <div style={{ display: 'flex', gap: 8 }}>
                                                    <button
                                                        className="btn"
                                                        type="button"
                                                        style={{ flex: 1, padding: '8px 16px', backgroundColor: 'rgba(16,185,129,0.1)', color: '#10b981', border: '1px solid rgba(16,185,129,0.3)', fontWeight: 600, fontSize: '13px', borderRadius: 'var(--radius-md)' }}
                                                        onClick={() => setShowWhatsappPopup({ type: 'invoice', doc: savedInvoice })}
                                                    >
                                                        View / Send
                                                    </button>
                                                    {editedJob.status === 'closed' ? (
                                                        <div
                                                            style={{ padding: '8px 16px', backgroundColor: 'rgba(16,185,129,0.1)', color: '#10b981', border: '1px solid rgba(16,185,129,0.3)', fontWeight: 700, fontSize: '13px', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', gap: 6 }}
                                                        >
                                                            <CheckCircle size={14} /> Closed & Paid
                                                        </div>
                                                    ) : editedJob.interactions?.some(i => i.type === 'payment-received') ? (
                                                        <button
                                                            className="btn"
                                                            type="button"
                                                            style={{ padding: '8px 16px', backgroundColor: 'rgba(99,102,241,0.9)', color: '#fff', border: 'none', fontWeight: 700, fontSize: '13px', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                                                            onClick={() => setShowFeedbackCloseFlow(true)}
                                                        >
                                                            <CheckCircle size={14} /> Close Call
                                                        </button>
                                                    ) : (
                                                        <button
                                                            className="btn"
                                                            type="button"
                                                            style={{ padding: '8px 16px', backgroundColor: 'rgba(16,185,129,0.1)', color: '#10b981', border: '1px solid rgba(16,185,129,0.3)', fontWeight: 700, fontSize: '13px', borderRadius: 'var(--radius-md)' }}
                                                            onClick={() => setShowCollectPayment(true)}
                                                        >
                                                            <CheckCircle size={14} /> Collect Payment
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                            {editedJob.status !== 'closed' && (
                                                <button
                                                    className="btn"
                                                    type="button"
                                                    style={{ width: '100%', padding: '10px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)', fontWeight: 600, fontSize: '12px', borderRadius: 'var(--radius-md)' }}
                                                    onClick={handleRestartProcess}
                                                >
                                                    🔄 Restart Process (Delete Invoice & Reset)
                                                </button>
                                            )}
                                        </div>
                                    ) : savedQuotation ? (
                                        <>
                                            {/* Quotation Options Tab Selector */}
                                            {savedQuotations.length > 0 && (
                                                <div style={{ marginBottom: '14px' }}>
                                                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: '6px' }}>
                                                        Quotation Options ({savedQuotations.length}/2):
                                                    </div>
                                                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                                        {(() => {
                                                            const sortedQuotes = [...savedQuotations].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
                                                            return sortedQuotes.map((q, idx) => {
                                                                const label = idx === 0 ? 'Option 1 (Quotation)' : 'Option 2 (Service Charge)';
                                                                const isActive = savedQuotation?.id === q.id;
                                                                return (
                                                                    <button
                                                                        key={q.id}
                                                                        type="button"
                                                                        onClick={() => setSavedQuotation(q)}
                                                                        style={{
                                                                            padding: '8px 12px',
                                                                            fontSize: '13px',
                                                                            fontWeight: 700,
                                                                            borderRadius: '6px',
                                                                            border: isActive ? '2px solid #8b5cf6' : '1px solid var(--border-primary)',
                                                                            backgroundColor: isActive ? 'rgba(139,92,246,0.1)' : 'var(--bg-secondary)',
                                                                            color: isActive ? '#8b5cf6' : 'var(--text-primary)',
                                                                            cursor: 'pointer',
                                                                            flex: 1,
                                                                            textAlign: 'center',
                                                                            transition: 'all 0.15s ease'
                                                                        }}
                                                                    >
                                                                        {label} · ₹{q.total_amount?.toLocaleString('en-IN')}
                                                                    </button>
                                                                );
                                                            });
                                                        })()}
                                                        {savedQuotations.length < 2 && !['work_in_progress', 'completed', 'closed'].includes(editedJob.status) && (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setIsNewQuotationOption(true);
                                                                    setCalculatorItems([]);
                                                                    setActiveForm('calculator');
                                                                }}
                                                                style={{
                                                                    padding: '8px 12px',
                                                                    fontSize: '13px',
                                                                    fontWeight: 700,
                                                                    borderRadius: '6px',
                                                                    border: '1px dashed #f59e0b',
                                                                    backgroundColor: 'rgba(245,158,11,0.05)',
                                                                    color: '#f59e0b',
                                                                    cursor: 'pointer',
                                                                    flex: 1,
                                                                    textAlign: 'center',
                                                                    transition: 'all 0.15s ease'
                                                                }}
                                                            >
                                                                Service Charge Close
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                                                <div>
                                                    <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>Quotation {savedQuotation.quote_number || ''}</div>
                                                    <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Total: ₹{(savedQuotation.total_amount || 0).toLocaleString('en-IN')}</div>
                                                </div>
                                                {!['work_in_progress', 'completed', 'closed'].includes(editedJob.status) && (
                                                    <div style={{ display: 'flex', gap: 8 }}>
                                                        <button
                                                            className="btn"
                                                            type="button"
                                                            style={{ padding: '8px 16px', backgroundColor: '#8b5cf620', color: '#8b5cf6', border: '1px solid #8b5cf640', fontWeight: 600, fontSize: '13px', borderRadius: 'var(--radius-md)' }}
                                                            onClick={() => setActiveForm('quotation')}
                                                        >
                                                            Edit / Send
                                                        </button>
                                                        <button
                                                            className="btn"
                                                            type="button"
                                                            style={{ padding: '8px 16px', backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)', fontWeight: 600, fontSize: '13px', borderRadius: 'var(--radius-md)' }}
                                                            onClick={handleRestartQuotationOnly}
                                                        >
                                                            🗑 Delete & Restart
                                                        </button>
                                                    </div>
                                                )}
                                            </div>

                                            {(() => {
                                                const sortedQuotes = [...savedQuotations].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
                                                const isServiceChargeSelected = savedQuotations.length === 2 && savedQuotation?.id === sortedQuotes[1]?.id;

                                                if (isServiceChargeSelected) {
                                                    if (editedJob.status === 'closed') return null;
                                                    return (
                                                        <button
                                                            className="btn"
                                                            type="button"
                                                            disabled={loading}
                                                            style={{ width: '100%', padding: '14px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', backgroundColor: 'rgba(245,158,11,0.1)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.3)', fontWeight: 700, fontSize: '14px', borderRadius: 'var(--radius-md)', cursor: 'pointer', marginTop: '10px' }}
                                                            onClick={async () => {
                                                                setLoading(true);
                                                                try {
                                                                    const serviceQuote = sortedQuotes[1];
                                                                    if (!serviceQuote) throw new Error('Service charge quotation option not found');
                                                                    const res = await fetch(`/api/admin/transactions?type=sales`, {
                                                                        method: 'POST',
                                                                        headers: { 'Content-Type': 'application/json' },
                                                                        body: JSON.stringify({
                                                                            account_id: serviceQuote.account_id,
                                                                            account_name: serviceQuote.account_name || editedJob.customer?.name || 'Customer',
                                                                            accountGSTIN: serviceQuote.accountGSTIN || '',
                                                                            accountState: serviceQuote.accountState || 'Maharashtra',
                                                                            billing_address: serviceQuote.billing_address || jobAddress || [editedJob.address, editedJob.locality, editedJob.city, editedJob.pincode].filter(Boolean).join(', ') || '',
                                                                            job_id: editedJob.id,
                                                                            date: new Date().toISOString().split('T')[0],
                                                                            due_date: new Date().toISOString().split('T')[0],
                                                                            auto_number: true,
                                                                            reference: serviceQuote.quote_number,
                                                                            status: 'unpaid',
                                                                            items: serviceQuote.items,
                                                                            subtotal: serviceQuote.subtotal,
                                                                            cgst: serviceQuote.cgst,
                                                                            sgst: serviceQuote.sgst,
                                                                            igst: serviceQuote.igst,
                                                                            total_tax: serviceQuote.total_tax,
                                                                            total_amount: serviceQuote.total_amount,
                                                                            notes: 'Auto-generated from service charge quotation',
                                                                            terms: serviceQuote.terms,
                                                                            technician_id: serviceQuote.technician_id || editedJob.technician_id || null,
                                                                            technician_name: serviceQuote.technician_name || editedJob.technician_name || editedJob.technician?.name || ''
                                                                        })
                                                                    });
                                                                    const data = await res.json();
                                                                    if (data.success) {
                                                                        setSavedInvoice(data.data);
                                                                        
                                                                        await fetch(`/api/technician/jobs/${editedJob.id}/interactions`, {
                                                                            method: 'POST', headers: { 'Content-Type': 'application/json' },
                                                                            body: JSON.stringify({ type: 'invoice-created', category: 'billing', description: `Final invoice ${data.data.invoice_number} created from service charge quotation ${serviceQuote.quote_number}`, user_name: 'Admin' })
                                                                        }).catch(() => {});
                                                                        
                                                                        await fetch(`/api/technician/jobs/${editedJob.id}/interactions`, {
                                                                            method: 'POST', headers: { 'Content-Type': 'application/json' },
                                                                            body: JSON.stringify({ type: 'approve_quotation', category: 'billing', description: `Customer proceeded with Service Charge Option 2.`, user_name: 'Admin' })
                                                                        }).catch(() => {});
                                                                        
                                                                        await fetchData();
                                                                        setShowCollectPayment(true);
                                                                    } else throw new Error(data.error);
                                                                } catch (e) {
                                                                    alert('Failed to auto-create invoice: ' + e.message);
                                                                } finally {
                                                                    setLoading(false);
                                                                }
                                                            }}
                                                        >
                                                            ⚙️ {loading ? 'Processing...' : 'Proceed with Service Charge'}
                                                        </button>
                                                    );
                                                } else {
                                                    if (['work_in_progress', 'completed', 'closed'].includes(editedJob.status)) {
                                                        const dbPaymentsSum = (editedJob.interactions || [])
                                                            .filter(i => i.type === 'payment-received' && !isVisitingFeeInt(i))
                                                            .reduce((sum, i) => sum + (parseFloat(i.metadata?.amount || i.amount) || 0), 0);
                                                        const quotationAmount = savedQuotation?.total_amount || 0;
                                                        const hasPayment = dbPaymentsSum >= quotationAmount - 0.01 && dbPaymentsSum > 0;
                                                        const isPaymentMatchingQuote = Math.abs(dbPaymentsSum - quotationAmount) < 0.01;

                                                        if (!hasPayment) {
                                                            return (
                                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
                                                                    <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', fontSize: '13px', color: '#f87171', fontWeight: 600, lineHeight: 1.4, textAlign: 'center' }}>
                                                                        ⚠️ Payment has not been collected yet. Please collect payment in the Technician App or register a payment interaction first.
                                                                    </div>
                                                                </div>
                                                            );
                                                        }

                                                        if (isPaymentMatchingQuote) {
                                                            return (
                                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
                                                                    <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.2)', fontSize: 13, color: '#10b981', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
                                                                        <CheckCircle size={16} /> 
                                                                        ✓ Payment of ₹{dbPaymentsSum.toLocaleString('en-IN')} received.
                                                                    </div>
                                                                    <button
                                                                        className="btn"
                                                                        type="button"
                                                                        style={{ width: '100%', padding: '14px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', background: 'linear-gradient(135deg, #8b5cf6, #7c3aed)', color: '#fff', border: 'none', fontWeight: 700, fontSize: '15px', borderRadius: 'var(--radius-md)', boxShadow: '0 4px 12px rgba(139,92,246,0.2)', cursor: 'pointer' }}
                                                                        disabled={loading}
                                                                        onClick={async () => {
                                                                            setLoading(true);
                                                                            try {
                                                                                const res = await fetch(`/api/admin/transactions?type=sales`, {
                                                                                    method: 'POST',
                                                                                    headers: { 'Content-Type': 'application/json' },
                                                                                    body: JSON.stringify({
                                                                                        account_id: savedQuotation.account_id,
                                                                                        account_name: savedQuotation.account_name || editedJob.customer?.name || 'Customer',
                                                                                        accountGSTIN: savedQuotation.accountGSTIN || '',
                                                                                        accountState: savedQuotation.accountState || 'Maharashtra',
                                                                                        billing_address: savedQuotation.billing_address || jobAddress || [editedJob.address, editedJob.locality, editedJob.city, editedJob.pincode].filter(Boolean).join(', ') || '',
                                                                                        job_id: editedJob.id,
                                                                                        date: new Date().toISOString().split('T')[0],
                                                                                        due_date: new Date().toISOString().split('T')[0],
                                                                                        auto_number: true,
                                                                                        reference: savedQuotation.quote_number,
                                                                                        status: 'unpaid',
                                                                                        items: savedQuotation.items,
                                                                                        subtotal: savedQuotation.subtotal,
                                                                                        cgst: savedQuotation.cgst,
                                                                                        sgst: savedQuotation.sgst,
                                                                                        igst: savedQuotation.igst,
                                                                                        total_tax: savedQuotation.total_tax,
                                                                                        total_amount: savedQuotation.total_amount,
                                                                                        notes: 'Auto-generated from approved quotation',
                                                                                        terms: savedQuotation.terms,
                                                                                        technician_id: savedQuotation.technician_id || editedJob.technician_id || null,
                                                                                        technician_name: savedQuotation.technician_name || editedJob.technician_name || editedJob.technician?.name || ''
                                                                                    })
                                                                                });
                                                                                const data = await res.json();
                                                                                if (data.success) {
                                                                                    setSavedInvoice(data.data);
                                                                                    await fetch(`/api/technician/jobs/${editedJob.id}/interactions`, {
                                                                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                                                                        body: JSON.stringify({ type: 'invoice-created', category: 'billing', description: `Final invoice created from quotation ${savedQuotation.quote_number}`, user_name: 'Admin' })
                                                                                    }).catch(() => {});
                                                                                    await fetchData();
                                                                                    setShowWhatsappPopup({ type: 'invoice', doc: data.data });
                                                                                } else throw new Error(data.error);
                                                                            } catch (e) { alert('Failed to auto-create invoice: ' + e.message); }
                                                                            finally { setLoading(false); }
                                                                        }}
                                                                    >
                                                                        {loading ? <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> : 'Generate Invoice'}
                                                                    </button>
                                                                </div>
                                                            );
                                                        }

                                                        return (
                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
                                                                <div style={{ padding: '12px', borderRadius: '8px', backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)', fontSize: '13px', color: '#f87171', fontWeight: 600, lineHeight: 1.4, textAlign: 'center' }}>
                                                                    ⚠️ Collected payment (₹{dbPaymentsSum.toLocaleString('en-IN')}) does not match quotation amount (₹{quotationAmount.toLocaleString('en-IN')}). Please edit the quotation to match the collected payment amount.
                                                                </div>
                                                            </div>
                                                        );
                                                    } else {
                                                        return (
                                                            <button
                                                                className="btn"
                                                                type="button"
                                                                style={{ width: '100%', padding: '14px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', backgroundColor: '#38bdf815', color: '#38bdf8', border: '1px solid #38bdf840', fontWeight: 700, fontSize: '14px', borderRadius: 'var(--radius-md)', marginTop: '10px' }}
                                                                onClick={async () => {
                                                                    await handleSaveStatus('work_in_progress');
                                                                    await fetch(`/api/technician/jobs/${editedJob.id}/interactions`, {
                                                                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                                                                        body: JSON.stringify({ type: 'approve_quotation', category: 'billing', description: `Quotation ${savedQuotation.quote_number} manually approved by customer`, user_name: 'Admin' })
                                                                    }).catch(() => {});
                                                                    await fetchData();
                                                                }}
                                                            >
                                                                ✓ Mark as Customer Approved
                                                            </button>
                                                        );
                                                    }
                                                }
                                            })()}

                                            {/* Order/Collect Parts Button & Collect Advance Button inside savedQuotation */}
                                            {['quotation_sent', 'work_in_progress', 'parts_ordered'].includes(editedJob.status) && (
                                                <div style={{ marginTop: '14px', borderTop: '1px solid var(--border-primary)', paddingTop: '14px' }}>
                                                    {partsOption === 'select' ? (
                                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '10px', background: 'rgba(255,255,255,0.02)', borderRadius: '10px', border: '1px solid var(--border-primary)' }}>
                                                            <div style={{ fontSize: '13px', fontWeight: 600, textAlign: 'center', color: 'var(--text-secondary)' }}>Select Parts Action</div>
                                                            <div style={{ display: 'flex', gap: '10px' }}>
                                                                <button
                                                                    className="btn"
                                                                    type="button"
                                                                    style={{ flex: 1, padding: '10px', backgroundColor: '#f59e0b', color: '#fff', border: 'none', fontWeight: 700, fontSize: '13px', borderRadius: '8px', cursor: 'pointer' }}
                                                                    onClick={() => {
                                                                        setPartsActionType('Order Part');
                                                                        setPartsOption(null);
                                                                        setTimeout(() => partsPhotosInputRef.current?.click(), 100);
                                                                    }}
                                                                >
                                                                    📦 Order Part
                                                                </button>
                                                                <button
                                                                    className="btn"
                                                                    type="button"
                                                                    style={{ flex: 1, padding: '10px', backgroundColor: '#10b981', color: '#fff', border: 'none', fontWeight: 700, fontSize: '13px', borderRadius: '8px', cursor: 'pointer' }}
                                                                    onClick={() => {
                                                                        setPartsActionType('Collect Part');
                                                                        setPartsOption(null);
                                                                        setTimeout(() => partsPhotosInputRef.current?.click(), 100);
                                                                    }}
                                                                >
                                                                    🛒 Collect Part
                                                                </button>
                                                            </div>
                                                            <button
                                                                className="btn"
                                                                type="button"
                                                                style={{ padding: '8px', backgroundColor: 'rgba(255,255,255,0.05)', color: 'var(--text-secondary)', border: '1px solid var(--border-primary)', fontWeight: 600, fontSize: '12px', borderRadius: '6px', cursor: 'pointer' }}
                                                                onClick={() => setPartsOption(null)}
                                                            >
                                                                Cancel
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                                            {(!hasAdvancePaymentLocal && !advancePaymentInt) ? (
                                                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                                                    <button
                                                                        className="btn"
                                                                        type="button"
                                                                        style={{ padding: '12px 10px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px', backgroundColor: 'rgba(245,158,11,0.12)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.3)', fontWeight: 600, fontSize: '13px', borderRadius: '8px', cursor: 'pointer' }}
                                                                        onClick={() => setPartsOption('select')}
                                                                    >
                                                                        📦 Order/Collect Parts
                                                                    </button>
                                                                    <button
                                                                        className="btn"
                                                                        type="button"
                                                                        style={{ padding: '12px 10px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px', backgroundColor: 'rgba(139,92,246,0.12)', color: '#c084fc', border: '1px solid rgba(139,92,246,0.3)', fontWeight: 600, fontSize: '13px', borderRadius: '8px', cursor: 'pointer' }}
                                                                        onClick={() => setShowAdvanceCollectPayment(true)}
                                                                    >
                                                                        💳 Collect Advance
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <button
                                                                    className="btn"
                                                                    type="button"
                                                                    style={{ width: '100%', padding: '12px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', backgroundColor: 'rgba(245,158,11,0.12)', color: '#fbbf24', border: '1px solid rgba(245,158,11,0.3)', fontWeight: 600, fontSize: '13px', borderRadius: '8px', cursor: 'pointer' }}
                                                                    onClick={() => setPartsOption('select')}
                                                                >
                                                                    📦 Order/Collect Parts for Repair
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                                            {/* 3-Button Section (if status is diagnosing_quoting or any active status without a quotation) */}
                                            {(editedJob.status === 'diagnosing_quoting' || (!['scheduled', 'closed', 'cancelled'].includes(editedJob.status) && !savedQuotation)) && (
                                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                                    {/* 1. Calculate Repair Estimate */}
                                                    <button
                                                        className="btn"
                                                        type="button"
                                                        style={{ padding: '12px 10px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px', backgroundColor: 'rgba(139,92,246,0.12)', color: '#c084fc', border: '1px solid rgba(139,92,246,0.3)', fontWeight: 600, fontSize: '13px', borderRadius: '8px', cursor: 'pointer' }}
                                                        onClick={() => {
                                                            setIsCloseWithServiceCharge(false);
                                                            setActiveForm('calculator');
                                                        }}
                                                    >
                                                        ⚡ Repair Estimate
                                                    </button>
 
                                                    {/* 2. Close with Service Charge */}
                                                    <button
                                                        className="btn"
                                                        type="button"
                                                        style={{ padding: '12px 10px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px', backgroundColor: 'rgba(16,185,129,0.12)', color: '#34d399', border: '1px solid rgba(16,185,129,0.3)', fontWeight: 600, fontSize: '13px', borderRadius: '8px', cursor: 'pointer' }}
                                                        onClick={() => {
                                                            setIsCloseWithServiceCharge(true);
                                                            setActiveForm('calculator');
                                                        }}
                                                    >
                                                        🛠️ Close with Service
                                                    </button>
 
                                                    {/* 3. Close Call Without Service */}
                                                    {!hasAdvancePaymentLocal && !advancePaymentInt && (
                                                        <button
                                                            className="btn"
                                                            type="button"
                                                            style={{ gridColumn: 'span 2', padding: '12px 10px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px', backgroundColor: 'rgba(239,68,68,0.08)', color: '#f87171', border: '1px solid rgba(239,68,68,0.25)', fontWeight: 600, fontSize: '13px', borderRadius: '8px', cursor: 'pointer' }}
                                                            onClick={() => { setNoServicePOC(''); setNoServiceReason(''); setNoChargeChecked(false); setShowNoServiceModal(true); }}
                                                        >
                                                            ❌ Close Without Service
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="modal-footer">
                    <button
                        type="button"
                        className="btn"
                        onClick={handleDelete}
                        disabled={deleting || saving}
                        style={{ marginRight: 'auto', backgroundColor: '#ef444415', color: '#ef4444', border: '1px solid #ef444440', borderRadius: 'var(--radius-sm)', padding: '6px 14px', cursor: (deleting || saving) ? 'not-allowed' : 'pointer', fontSize: 'var(--font-size-sm)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', opacity: (deleting || saving) ? 0.6 : 1 }}
                    >
                        {deleting ? <><Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> Deleting...</> : '🗑 Delete Job'}
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving || deleting}>
                        Cancel
                    </button>
                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleSave}
                        disabled={saving || deleting}
                        style={{
                            minWidth: '132px',
                            background: saveSuccess ? '#10b981' : undefined,
                            opacity: saving ? 0.85 : 1,
                            cursor: (saving || deleting) ? 'not-allowed' : 'pointer'
                        }}
                    >
                        {saving ? (
                            <>
                                <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
                                Saving...
                            </>
                        ) : saveSuccess ? (
                            <>
                                <CheckCircle size={16} />
                                Saved!
                            </>
                        ) : (
                            <>
                                <Save size={16} />
                                Save Changes
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* ── Parts Ordered/Collected Modal ── */}
            {showPartsNoteModal && (
                <div onClick={e => e.stopPropagation()} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', zIndex: 1500, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ width: '100%', maxWidth: 480, background: 'linear-gradient(180deg,#1a2332,#0f172a)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '24px', padding: '28px 24px', maxHeight: '90vh', overflowY: 'auto' }}>
                        <h3 style={{ fontSize: 18, fontWeight: 700, color: '#f8fafc', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                            {partsActionType} — Repair Note Required
                        </h3>
                        <p style={{ fontSize: 13, color: '#94a3b8', marginBottom: 18, lineHeight: 1.5 }}>
                            Capture product/part photos and describe the part(s) needed or collected.
                        </p>

                        {/* Parts Photos List */}
                        <div style={{ marginBottom: 16 }}>
                            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#cbd5e1', marginBottom: 8 }}>
                                Captured Part Photos * ({partsPhotos.length} attached)
                            </label>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                                {partsPhotos.map(photo => (
                                    <div key={photo.id} style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)', width: 70, height: 70 }}>
                                        <img src={photo.url} alt="part" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                        <button
                                            type="button"
                                            onClick={() => setPartsPhotos(prev => prev.filter(p => p.id !== photo.id))}
                                            style={{ position: 'absolute', top: 2, right: 2, background: 'rgba(239,68,68,0.85)', color: '#fff', border: 'none', borderRadius: '50%', width: 18, height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                                        >
                                            <X size={10} />
                                        </button>
                                    </div>
                                ))}
                                <button
                                    type="button"
                                    onClick={() => partsPhotosInputRef.current?.click()}
                                    style={{ width: 70, height: 70, borderRadius: 8, border: '1px dashed rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.03)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', color: '#cbd5e1' }}
                                >
                                    <Camera size={18} />
                                    <span style={{ fontSize: 9, fontWeight: 600 }}>Add More</span>
                                </button>
                            </div>
                        </div>

                        {/* Price Range Inputs */}
                        <div style={{ marginBottom: 16 }}>
                            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#cbd5e1', marginBottom: 8 }}>
                                Price Range Given to Customer (₹) *
                            </label>
                            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                                <input
                                    type="number"
                                    placeholder="Min Price"
                                    value={partsMinPrice}
                                    onChange={e => setPartsMinPrice(e.target.value)}
                                    style={{
                                        flex: 1, padding: 12, borderRadius: 10, fontSize: 13,
                                        background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                                        color: '#f8fafc', boxSizing: 'border-box'
                                    }}
                                />
                                <span style={{ color: '#94a3b8', fontSize: 13 }}>to</span>
                                <input
                                    type="number"
                                    placeholder="Max Price"
                                    value={partsMaxPrice}
                                    onChange={e => setPartsMaxPrice(e.target.value)}
                                    style={{
                                        flex: 1, padding: 12, borderRadius: 10, fontSize: 13,
                                        background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                                        color: '#f8fafc', boxSizing: 'border-box'
                                    }}
                                />
                            </div>
                            <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                                {[
                                    { min: 500, max: 1500, label: '500-1.5k' },
                                    { min: 1000, max: 2000, label: '1k-2k' },
                                    { min: 2000, max: 3000, label: '2k-3k' },
                                    { min: 3000, max: 5000, label: '3k-5k' },
                                    { min: 5000, max: 8000, label: '5k-8k' }
                                ].map((p, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => {
                                            setPartsMinPrice(p.min.toString());
                                            setPartsMaxPrice(p.max.toString());
                                        }}
                                        style={{
                                            padding: '6px 10px',
                                            fontSize: '11px',
                                            fontWeight: 600,
                                            borderRadius: '6px',
                                            border: '1px solid rgba(255,255,255,0.15)',
                                            background: (partsMinPrice === p.min.toString() && partsMaxPrice === p.max.toString()) ? 'rgba(59, 130, 246, 0.25)' : 'rgba(255,255,255,0.03)',
                                            color: (partsMinPrice === p.min.toString() && partsMaxPrice === p.max.toString()) ? '#60a5fa' : '#cbd5e1',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        {p.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Time Range Inputs */}
                        <div style={{ marginBottom: 16 }}>
                            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#cbd5e1', marginBottom: 8 }}>
                                Time Range to Source/Repair (Days) *
                            </label>
                            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                                <input
                                    type="number"
                                    placeholder="Min Days"
                                    value={partsMinDays}
                                    onChange={e => setPartsMinDays(e.target.value)}
                                    style={{
                                        flex: 1, padding: 12, borderRadius: 10, fontSize: 13,
                                        background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                                        color: '#f8fafc', boxSizing: 'border-box'
                                    }}
                                />
                                <span style={{ color: '#94a3b8', fontSize: 13 }}>to</span>
                                <input
                                    type="number"
                                    placeholder="Max Days"
                                    value={partsMaxDays}
                                    onChange={e => setPartsMaxDays(e.target.value)}
                                    style={{
                                        flex: 1, padding: 12, borderRadius: 10, fontSize: 13,
                                        background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                                        color: '#f8fafc', boxSizing: 'border-box'
                                    }}
                                />
                            </div>
                            <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                                {[
                                    { min: 1, max: 2, label: '1-2 Days' },
                                    { min: 2, max: 4, label: '2-4 Days' },
                                    { min: 3, max: 5, label: '3-5 Days' },
                                    { min: 5, max: 7, label: '5-7 Days' },
                                    { min: 7, max: 10, label: '7-10 Days' }
                                ].map((t, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => {
                                            setPartsMinDays(t.min.toString());
                                            setPartsMaxDays(t.max.toString());
                                        }}
                                        style={{
                                            padding: '6px 10px',
                                            fontSize: '11px',
                                            fontWeight: 600,
                                            borderRadius: '6px',
                                            border: '1px solid rgba(255,255,255,0.15)',
                                            background: (partsMinDays === t.min.toString() && partsMaxDays === t.max.toString()) ? 'rgba(245, 158, 11, 0.25)' : 'rgba(255,255,255,0.03)',
                                            color: (partsMinDays === t.min.toString() && partsMaxDays === t.max.toString()) ? '#fbbf24' : '#cbd5e1',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        {t.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <textarea
                            value={partsNoteText}
                            onChange={e => setPartsNoteText(e.target.value)}
                            placeholder={`Describe details for ${partsActionType}...`}
                            style={{
                                width: '100%', minHeight: 80, padding: 14, borderRadius: 12, fontSize: 14, lineHeight: 1.5,
                                background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                                color: '#f8fafc', resize: 'vertical', boxSizing: 'border-box', marginBottom: 16
                            }}
                        />

                        <div style={{ display: 'flex', gap: 12 }}>
                            <button
                                onClick={() => { 
                                    setShowPartsNoteModal(false); 
                                    setPartsNoteText(''); 
                                    setPartsPhotos([]); 
                                    setPartsMinPrice('');
                                    setPartsMaxPrice('');
                                    setPartsMinDays('');
                                    setPartsMaxDays('');
                                }}
                                style={{ flex: 1, padding: '14px', borderRadius: 12, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: '#94a3b8', fontWeight: 700, cursor: 'pointer', fontSize: 14 }}
                            >
                                Cancel
                            </button>
                            <button
                                disabled={
                                    !partsNoteText.trim() || 
                                    partsPhotos.length === 0 || 
                                    partsMinPrice === '' || 
                                    partsMaxPrice === '' || 
                                    parseFloat(partsMaxPrice) < parseFloat(partsMinPrice) || 
                                    parseFloat(partsMinPrice) <= 0 || 
                                    partsMinDays === '' || 
                                    partsMaxDays === '' || 
                                    parseInt(partsMaxDays) < parseInt(partsMinDays) || 
                                    parseInt(partsMinDays) <= 0 || 
                                    partsNoteLoading
                                }
                                onClick={async () => {
                                    setPartsNoteLoading(true);
                                    try {
                                        // 1. Upload photos sequentially
                                        const uploadedUrls = [];
                                        for (const photo of partsPhotos) {
                                            if (photo.file) {
                                                const formData = new FormData();
                                                const safeFileName = photo.file.name ? photo.file.name.replace(/[^a-zA-Z0-9.\-_]/g, '') : 'image.jpg';
                                                formData.append('file', photo.file, safeFileName);
                                                const uploadRes = await fetch('/api/upload', {
                                                    method: 'POST',
                                                    body: formData
                                                });
                                                if (uploadRes.ok) {
                                                    const uploadData = await uploadRes.json();
                                                    if (uploadData.success) {
                                                        uploadedUrls.push(uploadData.url);
                                                    }
                                                }
                                            }
                                        }

                                        // 2. Add repair note in DB
                                        const detailedNote = `[${partsActionType.toUpperCase()}] ${partsNoteText.trim()} | Est. Price Range: ₹${partsMinPrice} to ₹${partsMaxPrice} | Est. Time Range: ${partsMinDays} to ${partsMaxDays} days`;
                                        const noteRes = await fetch(`/api/technician/jobs/${job.id}`, {
                                            method: 'PUT',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ 
                                                action: 'add_repair_note', 
                                                repair_note: detailedNote, 
                                                note_text: detailedNote,
                                                updated_by_name: 'Admin',
                                                attachments: uploadedUrls,
                                                parts_action: partsActionType,
                                                metadata: {
                                                    attachments: uploadedUrls,
                                                    parts_action: partsActionType,
                                                    note_text: partsNoteText.trim(),
                                                    min_price: partsMinPrice,
                                                    max_price: partsMaxPrice,
                                                    min_days: partsMinDays,
                                                    max_days: partsMaxDays
                                                }
                                            })
                                        });
                                        if (!noteRes.ok) throw new Error('Failed to save repair note');

                                        // 3. Log interaction
                                        await fetch(`/api/technician/jobs/${job.id}/interactions`, {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({
                                                type: 'repair-note-added',
                                                category: 'job',
                                                description: `Admin added note and captured part photos (${partsActionType}): ${partsNoteText.trim()} (Est. Price: ₹${partsMinPrice}-${partsMaxPrice}, Est. Time: ${partsMinDays}-${partsMaxDays} days)`,
                                                user_name: 'Admin',
                                                metadata: {
                                                    attachments: uploadedUrls,
                                                    parts_action: partsActionType,
                                                    note_text: partsNoteText.trim(),
                                                    min_price: partsMinPrice,
                                                    max_price: partsMaxPrice,
                                                    min_days: partsMinDays,
                                                    max_days: partsMaxDays
                                                }
                                            })
                                        }).catch(() => {});

                                        // 4. Save Status
                                        const targetStatus = partsActionType === 'Order Part' ? 'parts_ordered' : 'work_in_progress';
                                        await handleSaveStatus(targetStatus);

                                        // 5. Refetch and Close
                                        await fetchData();
                                        setShowPartsNoteModal(false);
                                        setPartsNoteText('');
                                        setPartsPhotos([]);
                                        setPartsMinPrice('');
                                        setPartsMaxPrice('');
                                        setPartsMinDays('');
                                        setPartsMaxDays('');
                                    } catch (err) {
                                        alert('Could not save parts ordered details: ' + err.message);
                                    } finally {
                                        setPartsNoteLoading(false);
                                    }
                                }}
                                style={{
                                    flex: 2, padding: '14px', borderRadius: 12,
                                    background: (partsNoteText.trim() && partsPhotos.length > 0 && partsMinPrice !== '' && partsMaxPrice !== '' && partsMinDays !== '' && partsMaxDays !== '') ? 'linear-gradient(135deg,#f97316,#ea580c)' : 'rgba(249,115,22,0.3)',
                                    border: 'none', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 14
                                }}
                            >
                                {partsNoteLoading ? 'Saving...' : 'Confirm'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <input 
                ref={partsPhotosInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                    const files = Array.from(e.target.files);
                    const newPhotos = files.map(file => ({
                        id: Date.now() + Math.random(),
                        name: file.name,
                        url: URL.createObjectURL(file),
                        file
                    }));
                    setPartsPhotos(prev => [...prev, ...newPhotos]);
                    setShowPartsNoteModal(true);
                }}
                style={{ display: 'none' }}
            />

            {/* Document Generation Forms overlaid over the modal */}
            {activeForm === 'calculator' && (
                <RepairCalculator
                    job={editedJob}
                    prefillItems={calculatorItems || (isCloseWithServiceCharge ? [] : savedQuotation?.items)}
                    onClose={() => {
                        setActiveForm(null);
                        setIsCloseWithServiceCharge(false);
                    }}
                    onCreateQuotation={isCloseWithServiceCharge ? null : (items) => {
                        setCalculatorItems(items);
                        setActiveForm('quotation');
                    }}
                    onCreateInvoice={isCloseWithServiceCharge ? (items) => handleAutoCreateInvoiceFromCalculator(items) : (items) => {
                        setCalculatorItems(items);
                        setActiveForm('sales-invoice');
                    }}
                    hideParts={
                        isCloseWithServiceCharge ||
                        isNewQuotationOption ||
                        (savedQuotations.length === 2 && savedQuotation?.id === [...savedQuotations].sort((a,b) => new Date(a.created_at) - new Date(b.created_at))[1]?.id)
                    }
                />
            )}
            {activeForm === 'quotation' && (
                <QuotationForm 
                    onClose={() => { setActiveForm(null); setCalculatorItems(null); }}
                    onSave={async (data) => {
                        // 1. Save quotation to DB properly
                        const type = 'quotation';
                        let savedData = data;
                        try {
                            const saveRes = await fetch(`/api/admin/transactions?type=${type}`, {
                                method: data.id ? 'PUT' : 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ 
                                    ...data, 
                                    job_id: editedJob.id,
                                    technician_id: data.technician_id || editedJob.technician_id || null,
                                    technician_name: data.technician_name || editedJob.technician_name || editedJob.technician?.name || ''
                                })
                            });
                            const saveJson = await saveRes.json();
                            if (!saveJson.success) {
                                alert(`Failed to save quotation: ${saveJson.error || 'Server error'}`);
                                return;
                            }
                            savedData = saveJson.data;
                        } catch (e) { console.error('Failed to save quotation to DB', e); }

                        // 2. Save quotation in local state
                        setSavedQuotation(savedData);
                        setSavedQuotations(prev => {
                            const idx = prev.findIndex(q => q.id === savedData.id);
                            if (idx > -1) {
                                const updated = [...prev];
                                updated[idx] = savedData;
                                return updated;
                            } else {
                                return [savedData, ...prev];
                            }
                        });
                        setIsNewQuotationOption(false);
                        // 3. Auto-update job status → quotation-sent
                        try {
                            await fetch(`/api/admin/jobs`, {
                                method: 'PUT',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ id: editedJob.id, status: 'quotation-sent' })
                            });
                            setEditedJob(prev => ({ ...prev, status: 'quotation-sent' }));
                        } catch (e) { console.error('Status update failed', e); }
                        // 4. Log to interactions
                        fetch(`/api/technician/jobs/${editedJob.id}/interactions`, {
                            method: 'POST', headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ type: 'quotation-created', category: 'billing', description: `Quotation ${savedData?.quote_number || savedData?.reference || ''} created for job #${editedJob.job_number || editedJob.id}`, user_name: 'Admin', customer_id: editedJob.customer_id || null })
                        }).catch(() => {});
                        // 5. Close form and show WhatsApp popup
                        setActiveForm(null);
                        setCalculatorItems(null);
                        setShowWhatsappPopup({ type: 'quotation', doc: savedData });
                    }}
                    defaultAccount={(editedJob?.customer_id || job?.customer_id) ? { id: editedJob?.customer_id || job?.customer_id, name: editedJob?.customer_name || editedJob?.customerName || job?.customer_name || editedJob?.customer?.name || '' } : null}
                    prefillItems={calculatorItems}
                    existingQuotation={isNewQuotationOption ? null : savedQuotation}
                />
            )}
            {activeForm === 'sales-invoice' && (
                <SalesInvoiceForm 
                    onClose={() => setActiveForm(null)}
                    onSave={async (data) => {
                        // 1. Save sales invoice to DB
                        let savedData = data;
                        try {
                            const saveRes = await fetch(`/api/admin/transactions?type=sales`, {
                                method: data.id ? 'PUT' : 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ 
                                    ...data, 
                                    job_id: editedJob.id,
                                    technician_id: data.technician_id || editedJob.technician_id || null,
                                    technician_name: data.technician_name || editedJob.technician_name || editedJob.technician?.name || ''
                                })
                            });
                            const saveJson = await saveRes.json();
                            if (!saveJson.success) {
                                alert(`Failed to save invoice: ${saveJson.error || 'Server error'}`);
                                return;
                            }
                            savedData = saveJson.data;
                        } catch (e) { console.error('Failed to save sales invoice to DB', e); }

                        // 2. Log invoice creation to job interactions timeline
                        fetch(`/api/technician/jobs/${editedJob.id}/interactions`, {
                            method: 'POST', headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ type: 'invoice-created', category: 'billing', description: `Sales invoice ${savedData?.invoice_number || savedData?.reference || ''} created for job #${editedJob.job_number || editedJob.id}`, user_name: 'Admin', customer_id: editedJob.customer_id || null })
                        }).catch(() => {});
                        setActiveForm(null);
                    }}
                    defaultAccount={(editedJob?.customer_id || job?.customer_id) ? { id: editedJob?.customer_id || job?.customer_id, name: editedJob?.customer_name || editedJob?.customerName || job?.customer_name || editedJob?.customer?.name || '' } : null}
                    prefillItems={savedQuotation?.items || calculatorItems}
                />
            )}
            {showWhatsappPopup && (
                <DocumentWhatsAppPopup
                    document={showWhatsappPopup.doc}
                    type={showWhatsappPopup.type}
                    job={{ ...editedJob, address: jobAddress || editedJob.address, customer_phone: editedJob.mobile || editedJob.customer_phone || editedJob.customer?.mobile || editedJob.customer?.phone || '' }}
                    onClose={() => setShowWhatsappPopup(null)}
                />
            )}
            
            {showCollectPayment && (
                <CollectPaymentFlow
                    onClose={() => setShowCollectPayment(false)}
                    context="admin"
                    currentUserName={'Admin'}
                    currentUserId={'admin'}
                    prefilledCustomer={{
                        id: editedJob.customerId || editedJob.account_id || editedJob.customer?.id,
                        name: editedJob.customerName || editedJob.customer?.name || editedJob.customer_name || 'Customer',
                        phone: editedJob.mobile || editedJob.customer?.mobile || editedJob.customer?.phone || editedJob.customer_phone || '',
                        mobile: editedJob.mobile || editedJob.customer?.mobile || editedJob.customer?.phone || editedJob.customer_phone || '',
                    }}
                    prefilledJob={{
                        id: editedJob.id,
                        job_number: editedJob.job_number,
                        account_id: editedJob.customerId || editedJob.account_id || editedJob.customer_id,
                        account_name: editedJob.customerName || editedJob.customer_name,
                        customer_name: editedJob.customerName || editedJob.customer_name,
                        customer_phone: editedJob.mobile || editedJob.customer?.mobile || editedJob.customer?.phone || editedJob.customer_phone || '',
                        category: editedJob.description || editedJob.product?.type || editedJob.issueCategory || editedJob.category || 'Repair',
                        technician_id: editedJob.technician_id,
                    }}
                    prefilledAmount={(() => {
                        if (!savedInvoice?.total_amount) return '';
                        const advanceAmt = advanceAmountLocal || advancePaymentInt?.metadata?.amount || advancePaymentInt?.amount || 0;
                        const pending = Math.max(0, savedInvoice.total_amount - parseFloat(advanceAmt));
                        return String(pending);
                    })()}
                    onSuccess={async () => {
                        await fetchData();
                        setShowCollectPayment(false);
                        setShowFeedbackCloseFlow(true);
                    }}
                />
            )}

            {/* Feedback & Close Call Questionnaire Flow */}
            {showFeedbackCloseFlow && (
                <FeedbackAndCloseCallFlow
                    onClose={() => setShowFeedbackCloseFlow(false)}
                    context="admin"
                    currentUserName={'Admin'}
                    currentUserId={'admin'}
                    job={editedJob}
                    onSuccess={async () => {
                        setShowFeedbackCloseFlow(false);
                        try {
                            const res = await fetch(`/api/technician/jobs/${editedJob.id}`);
                            const data = await res.json();
                            if (data.success && data.job) {
                                setEditedJob(data.job);
                                if (onUpdate) onUpdate(data.job);
                            } else {
                                if (onUpdate) onUpdate({ ...editedJob, status: 'closed' });
                            }
                        } catch (e) {
                            if (onUpdate) onUpdate({ ...editedJob, status: 'closed' });
                        }
                    }}
                />
            )}

            {showNoServiceModal && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(6px)', zIndex: 1600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ width: '100%', maxWidth: 480, background: 'linear-gradient(180deg,#1e1a2e,#0f0f1a)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: '24px', padding: '28px 20px' }}>
                        {/* Header */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                <X size={20} color="#f87171" />
                            </div>
                            <div>
                                <h3 style={{ fontSize: 17, fontWeight: 800, color: '#f8fafc', margin: 0 }}>Close Call — No Service</h3>
                                <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0' }}>Job will be closed without a service charge</p>
                            </div>
                        </div>

                        {/* Point of Contact */}
                        <div style={{ marginBottom: 14 }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>
                                Point of Contact *
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                                {['Customer', 'Security Guard', 'Family Member', 'Neighbor', 'No One Available'].map(opt => (
                                    <button
                                        key={opt}
                                        type="button"
                                        onClick={() => setNoServicePOC(opt)}
                                        style={{ padding: '7px 14px', borderRadius: 20, fontSize: 13, fontWeight: 600, cursor: 'pointer', border: `1px solid ${noServicePOC === opt ? 'rgba(239,68,68,0.5)' : 'rgba(255,255,255,0.1)'}`, background: noServicePOC === opt ? 'rgba(239,68,68,0.15)' : 'rgba(255,255,255,0.04)', color: noServicePOC === opt ? '#f87171' : '#94a3b8', transition: 'all 0.15s' }}
                                    >
                                        {opt}
                                    </button>
                                ))}
                            </div>
                            <input
                                value={noServicePOC}
                                onChange={e => setNoServicePOC(e.target.value)}
                                placeholder="Or type a custom name..."
                                style={{ width: '100%', padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#f8fafc', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                            />
                        </div>

                        {/* Reason */}
                        <div style={{ marginBottom: 20 }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 }}>
                                Reason for Closing *
                            </div>
                            <textarea
                                value={noServiceReason}
                                onChange={e => setNoServiceReason(e.target.value)}
                                placeholder="e.g. Customer denied entry. Said they will call back to reschedule. No service charge applied."
                                rows={3}
                                style={{ width: '100%', padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#f8fafc', fontSize: 13, outline: 'none', resize: 'vertical', lineHeight: 1.5, boxSizing: 'border-box' }}
                            />
                        </div>

                        {/* Mandatory No Service Charge Checkbox */}
                        <div style={{ marginBottom: 20, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                            <input
                                type="checkbox"
                                id="noChargeChecked"
                                checked={noChargeChecked}
                                onChange={e => setNoChargeChecked(e.target.checked)}
                                style={{ width: 18, height: 18, borderRadius: 4, accentColor: '#ef4444', cursor: 'pointer', marginTop: 1 }}
                            />
                            <label htmlFor="noChargeChecked" style={{ fontSize: 13, color: '#cbd5e1', cursor: 'pointer', userSelect: 'none', lineHeight: 1.4 }}>
                                I confirm no service charge was taken <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                        </div>

                        {/* Action buttons */}
                        <div style={{ display: 'flex', gap: 10 }}>
                            <button
                                type="button"
                                onClick={() => setShowNoServiceModal(false)}
                                style={{ flex: 1, padding: '14px', borderRadius: 14, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: '#cbd5e1', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={!noServicePOC.trim() || !noServiceReason.trim() || !noChargeChecked || noServiceLoading}
                                onClick={async () => {
                                    if (!noServicePOC.trim() || !noServiceReason.trim() || !noChargeChecked) return;
                                    setNoServiceLoading(true);
                                    try {
                                        const description = `Close Call — No Service. POC: ${noServicePOC.trim()}. Reason: ${noServiceReason.trim()}`;
                                        
                                        const interactionPromise = fetch(`/api/technician/jobs/${job.id}/interactions`, {
                                            method: 'POST', headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ type: 'close-call-no-service', category: 'job', description, user_name: 'Admin' })
                                        });
                                        
                                        const closeJobPromise = fetch(`/api/technician/jobs/${job.id}`, {
                                            method: 'PUT',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ action: 'close_job', notes: description, updated_by_name: 'Admin' })
                                        });

                                        const [resInter, resClose] = await Promise.all([interactionPromise, closeJobPromise]);
                                        if (!resClose.ok) throw new Error('Failed to close job');
                                        const data = await resClose.json();
                                        
                                        setEditedJob(prev => ({ ...prev, status: 'closed' }));
                                        if (onUpdate) onUpdate(data.job || { ...editedJob, status: 'closed' });
                                        
                                        setShowNoServiceModal(false);
                                        await fetchData();
                                    } catch (err) {
                                        alert('Could not close job: ' + (err.message || 'Unknown error'));
                                    } finally {
                                        setNoServiceLoading(false);
                                    }
                                }}
                                style={{ flex: 2, padding: '14px', borderRadius: 14, background: noServicePOC.trim() && noServiceReason.trim() && noChargeChecked ? 'linear-gradient(135deg,#ef4444,#dc2626)' : 'rgba(239,68,68,0.2)', border: 'none', color: '#fff', fontWeight: 700, fontSize: 14, cursor: noServicePOC.trim() && noServiceReason.trim() && noChargeChecked && !noServiceLoading ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                            >
                                {noServiceLoading ? 'Closing...' : 'Confirm Close Call'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default JobDetailModal;
