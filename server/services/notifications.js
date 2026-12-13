const { v4: uuid } = require('uuid');
const { getDb } = require('../db');

function createNotification({ userId, type, title, body, data }) {
  const db = getDb();
  const id = uuid();
  db.prepare(`
    INSERT INTO notifications (id, user_id, type, title, body, data, created_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(id, userId, type, title, body || null, data ? JSON.stringify(data) : null);
  return id;
}

function notifyViewingRequest(viewing, property) {
  createNotification({
    userId: viewing.landlord_id,
    type: 'viewing_request',
    title: 'New Property Viewing Request',
    body: `${viewing.seeker_name} requested a viewing for "${property.title}" on ${viewing.preferred_date}${viewing.preferred_time ? ' at ' + viewing.preferred_time : ''}.`,
    data: {
      viewingId: viewing.id,
      propertyId: property.id,
      reference: viewing.reference,
      seekerName: viewing.seeker_name,
      seekerPhone: viewing.seeker_phone,
      preferredDate: viewing.preferred_date,
      preferredTime: viewing.preferred_time
    }
  });
}

function notifyViewingStatus(viewing, property, seekerId) {
  const statusLabels = {
    accepted: 'accepted',
    declined: 'declined',
    reschedule_proposed: 'proposed a new time for',
    cancelled: 'cancelled',
    completed: 'marked as completed'
  };
  const label = statusLabels[viewing.status] || viewing.status;
  createNotification({
    userId: seekerId,
    type: 'viewing_status',
    title: `Viewing request ${viewing.status.replace('_', ' ')}`,
    body: `Your viewing request for "${property.title}" was ${label}.`,
    data: {
      viewingId: viewing.id,
      propertyId: property.id,
      status: viewing.status,
      landlordMessage: viewing.landlord_message,
      proposedDate: viewing.proposed_date,
      proposedTime: viewing.proposed_time
    }
  });
}

function notifyEnquiry(enquiry, property) {
  createNotification({
    userId: enquiry.landlord_id,
    type: 'enquiry',
    title: 'New property enquiry',
    body: `${enquiry.name} sent an enquiry about "${property.title}".`,
    data: {
      enquiryId: enquiry.id,
      propertyId: property.id,
      name: enquiry.name,
      phone: enquiry.phone
    }
  });
}

module.exports = {
  createNotification,
  notifyViewingRequest,
  notifyViewingStatus,
  notifyEnquiry
};