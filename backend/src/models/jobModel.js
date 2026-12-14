const mongoose = require('mongoose');
const { getDbStatus } = require('../config/db');

// Define Schema for Mongoose
const JobSchema = new mongoose.Schema({
  url: { type: String, required: true },
  status: { type: String, enum: ['pending', 'processing', 'completed', 'failed'], default: 'pending' },
  error: { type: String, default: null },
  scores: {
    performance: { type: Number, default: 0 },
    ux: { type: Number, default: 0 },
    seo: { type: Number, default: 0 },
    security: { type: Number, default: 0 },
    overall: { type: Number, default: 0 }
  },
  performanceDetails: { type: mongoose.Schema.Types.Mixed, default: {} },
  uxDetails: { type: mongoose.Schema.Types.Mixed, default: {} },
  seoDetails: { type: mongoose.Schema.Types.Mixed, default: {} },
  securityDetails: { type: mongoose.Schema.Types.Mixed, default: {} },
  combinedInsights: { type: [String], default: [] },
  aiSuggestions: { type: String, default: null },
  techStack: { type: mongoose.Schema.Types.Mixed, default: [] },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
}, {
  timestamps: true
});

const MongooseJobModel = mongoose.model('Job', JobSchema);

// In-Memory Database Map for Fallback
const inMemoryStore = new Map();

/**
 * Normalizes Mongoose document and plain object so they share the same JS format.
 */
function normalizeDoc(doc) {
  if (!doc) return null;
  if (doc.toObject) {
    const obj = doc.toObject();
    obj.id = obj._id.toString();
    return obj;
  }
  return doc;
}

// Facade Pattern: Mimic mongoose query methods
const Job = {
  /**
   * Creates a new Job.
   * @param {object} data 
   * @returns {Promise<object>}
   */
  create: async (data) => {
    const isMongo = getDbStatus();
    if (isMongo) {
      const doc = await MongooseJobModel.create(data);
      return normalizeDoc(doc);
    } else {
      const now = new Date();
      const mockId = data.id || Math.random().toString(36).substring(2, 15);
      const newJob = {
        id: mockId,
        _id: mockId,
        status: 'pending',
        scores: { performance: 0, ux: 0, seo: 0, security: 0, overall: 0 },
        performanceDetails: {},
        uxDetails: {},
        seoDetails: {},
        securityDetails: {},
        combinedInsights: [],
        aiSuggestions: null,
        techStack: [],
        createdAt: now,
        updatedAt: now,
        ...data,
      };
      inMemoryStore.set(mockId, newJob);
      return newJob;
    }
  },

  /**
   * Finds a Job by ID.
   * @param {string} id 
   * @returns {Promise<object|null>}
   */
  findById: async (id) => {
    const isMongo = getDbStatus();
    if (isMongo) {
      const doc = await MongooseJobModel.findById(id);
      return normalizeDoc(doc);
    } else {
      const job = inMemoryStore.get(id);
      return job ? { ...job } : null;
    }
  },

  /**
   * Finds a Job by ID and updates it.
   * @param {string} id 
   * @param {object} updateDoc 
   * @param {object} options 
   * @returns {Promise<object|null>}
   */
  findByIdAndUpdate: async (id, updateDoc, options = { new: true }) => {
    const isMongo = getDbStatus();
    if (isMongo) {
      const doc = await MongooseJobModel.findByIdAndUpdate(id, updateDoc, options);
      return normalizeDoc(doc);
    } else {
      const job = inMemoryStore.get(id);
      if (!job) return null;

      // Extract updates (handle nesting structure for scores if update is partial)
      const merged = { ...job, ...updateDoc, updatedAt: new Date() };
      
      // Handle nested fields merging
      if (updateDoc.scores) {
        merged.scores = { ...job.scores, ...updateDoc.scores };
      }
      if (updateDoc.performanceDetails) {
        merged.performanceDetails = { ...job.performanceDetails, ...updateDoc.performanceDetails };
      }
      if (updateDoc.uxDetails) {
        merged.uxDetails = { ...job.uxDetails, ...updateDoc.uxDetails };
      }
      if (updateDoc.seoDetails) {
        merged.seoDetails = { ...job.seoDetails, ...updateDoc.seoDetails };
      }
      if (updateDoc.securityDetails) {
        merged.securityDetails = { ...job.securityDetails, ...updateDoc.securityDetails };
      }

      inMemoryStore.set(id, merged);
      return { ...merged };
    }
  },

  /**
   * Returns lists of jobs (e.g. for audit logs)
   * @param {object} query 
   * @param {number} limit 
   * @returns {Promise<Array>}
   */
  find: async (query = {}, limit = 20) => {
    const isMongo = getDbStatus();
    if (isMongo) {
      const docs = await MongooseJobModel.find(query).sort({ createdAt: -1 }).limit(limit);
      return docs.map(normalizeDoc);
    } else {
      const jobs = Array.from(inMemoryStore.values())
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, limit);
      return jobs.map(j => ({ ...j }));
    }
  }
};

module.exports = Job;
