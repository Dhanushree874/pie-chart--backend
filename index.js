
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();
const PORT = 4000;

// MongoDB connection string (replace with your own credentials)
const MONGO_URI = 'mongodb+srv://dhanushreerai186:nGWNlBMmbS9SNg03@cluster0.ndhogoh.mongodb.net/utsav?retryWrites=true&w=majority&appName=Cluster0';

// Connect to MongoDB
mongoose.connect(MONGO_URI)
  .then(() => console.log('✅ MongoDB connected'))
  .catch(err => console.error('❌ MongoDB connection error:', err));

// Define flexible schemas for collections (no strict schema to allow any structure)
const Entity = mongoose.model('Entity', new mongoose.Schema({}, { strict: false }), 'kdpEntity.entities');
const ParentEntity = mongoose.model('ParentEntity', new mongoose.Schema({}, { strict: false }), 'kdpEntity.parententities');
const SGPUEvent = mongoose.model('SGPUEvent', new mongoose.Schema({}, { strict: false }), 'kdpEntity.sgpuevents');
const UtsavVaradi = mongoose.model('UtsavVaradi', new mongoose.Schema({}, { strict: false }), 'kdpEntity.utsavvaradis');

app.use(cors());
app.use(express.json());

// Helper function to convert MongoDB ObjectId to string
const toIdString = (obj) => obj.toString();

/**
 * API: Get all Nagar names
 */
app.get('/api/nagars', async (req, res) => {
  try {
    const entities = await Entity.find({}, { name: 1 });
    const nagars = [...new Set(entities.map(e => e.name).filter(Boolean))]; // unique names
    res.json(nagars);
  } catch (err) {
    console.error('Error fetching nagars:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});


app.get('/api/drilldown', async (req, res) => {
  try {
    const { level, nagar, vasati, upavasati } = req.query;

    // Load all events and varadis
    const events = await SGPUEvent.find({});
    const varadis = await UtsavVaradi.find({});

    // Map event _id to its varadis for quick sum
    const eventVaradiMap = new Map();
    varadis.forEach(v => {
      const eventId = v.utsav?.toString();
      if (!eventId) return;
      if (!eventVaradiMap.has(eventId)) eventVaradiMap.set(eventId, []);
      eventVaradiMap.get(eventId).push(v);
    });

    // Group events by requested level label and filter by query params
    const groups = new Map();

    events.forEach(evt => {
      if (level === 'vasati' && evt.nagar?.trim() === nagar?.trim()) {
        const label = evt.vasati?.trim();
        if (!label) return;
        if (!groups.has(label)) groups.set(label, []);
        groups.get(label).push(evt._id.toString());
      }
      else if (level === 'upavasati' && evt.vasati?.trim() === vasati?.trim()) {
        const label = evt.upavasati?.trim();
        if (!label) return;
        if (!groups.has(label)) groups.set(label, []);
        groups.get(label).push(evt._id.toString());
      }
      else if (level === 'utsav' && evt.upavasati?.trim() === upavasati?.trim()) {
        const label = evt.name?.trim() || 'Unnamed Utsav';
        if (!groups.has(label)) groups.set(label, []);
        groups.get(label).push(evt._id.toString());
      }
    });

    // Sum arpaks for each label group
    const result = [];
    for (const [label, eventIds] of groups.entries()) {
      let total = 0;
      eventIds.forEach(eid => {
        const varadiList = eventVaradiMap.get(eid) || [];
        varadiList.forEach(v => { total += v.arpaks || 0; });
      });
      if (total > 0) result.push({ label, value: total });
    }

    res.json(result);
  } catch (err) {
    console.error('Drilldown API error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * API: Get Upavasathis under a specific Vasathi
 * Path param: vasathiName
 */
app.get('/api/upavasathis/:vasathiName', async (req, res) => {
  try {
    const vasathiName = req.params.vasathiName?.trim();
    if (!vasathiName) return res.status(400).json({ error: 'vasathiName is required' });

    const entities = await Entity.find({});
    const parents = await ParentEntity.find({});

    // Map entity names to IDs
    const nameToId = new Map(entities.map(e => [e.name?.trim(), toIdString(e._id)]));
    const idToEntity = new Map(entities.map(e => [toIdString(e._id), e]));

    // Build parent-child relationship map
    const parentMap = new Map();
    parents.forEach(p => {
      const parentId = toIdString(p.parentEntity);
      const childId = toIdString(p.currentEntity);
      if (!parentMap.has(parentId)) parentMap.set(parentId, []);
      parentMap.get(parentId).push(childId);
    });

    // Get Vasathi ID and its children (Upavasathis)
    const vasathiId = nameToId.get(vasathiName);
    if (!vasathiId) return res.status(404).json({ error: `Vasathi '${vasathiName}' not found` });

    const upavasathiIds = parentMap.get(vasathiId) || [];
    const upavasathis = upavasathiIds.map(id => {
      const e = idToEntity.get(id);
      return e ? { id, name: e.name } : null;
    }).filter(Boolean);

    res.json(upavasathis);
  } catch (err) {
    console.error('Error fetching upavasathis:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Start the server
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
