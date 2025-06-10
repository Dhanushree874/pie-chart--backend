const mongoose = require('mongoose');

const ParentEntitySchema = new mongoose.Schema({
  currentEntity: mongoose.Schema.Types.ObjectId,
  parentEntity: mongoose.Schema.Types.ObjectId
});

module.exports = mongoose.model('ParentEntity', ParentEntitySchema, 'kdpEntity.parententities');
