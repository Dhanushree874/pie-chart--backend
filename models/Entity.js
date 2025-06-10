const mongoose = require('mongoose');

const EntitySchema = new mongoose.Schema({
  name: String,
  sthara: mongoose.Schema.Types.ObjectId
});

module.exports = mongoose.model('Entity', EntitySchema, 'kdpEntity.entities');

