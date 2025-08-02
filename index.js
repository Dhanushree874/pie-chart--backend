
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

    if (!level) return res.status(400).json({ error: 'level is required' });

    let matchQuery = {};
    if (level === 'vasati') {
      if (!nagar) return res.status(400).json({ error: 'nagar is required for vasati level' });
      matchQuery.nagar = nagar.trim();
    } else if (level === 'upavasati') {
      if (!vasati) return res.status(400).json({ error: 'vasati is required for upavasati level' });
      matchQuery.vasati = vasati.trim();
    } else if (level === 'utsav') {
      if (!upavasati) return res.status(400).json({ error: 'upavasati is required for utsav level' });
      matchQuery.upavasati = upavasati.trim();
    }

    // Fetch only matching events
    const events = await SGPUEvent.find(matchQuery, { _id: 1, name: 1, vasati: 1, upavasati: 1 });

    const eventIds = events.map(e => e._id);

    // Sum arpaks using aggregation directly in MongoDB
    const varadis = await UtsavVaradi.aggregate([
      { $match: { utsav: { $in: eventIds } } },
      {
        $group: {
          _id: '$utsav',
          totalArpaks: { $sum: '$arpaks' }
        }
      }
    ]);

    const varadiMap = new Map(varadis.map(v => [v._id.toString(), v.totalArpaks]));

    const resultMap = new Map();

    events.forEach(evt => {
      const eventId = evt._id.toString();
      const count = varadiMap.get(eventId) || 0;
      if (count === 0) return;

      let label = '';
      if (level === 'vasati') label = evt.vasati?.trim();
      else if (level === 'upavasati') label = evt.upavasati?.trim();
      else if (level === 'utsav') label = evt.name?.trim() || 'Unnamed Utsav';

      if (!label) return;

      if (!resultMap.has(label)) resultMap.set(label, 0);
      resultMap.set(label, resultMap.get(label) + count);
    });

    const result = Array.from(resultMap.entries()).map(([label, value]) => ({ label, value }));

    res.json(result);
  } catch (err) {
    console.error('Drilldown API error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});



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
