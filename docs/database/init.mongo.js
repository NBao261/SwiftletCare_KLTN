// SwiftletCare – MongoDB database script (collections, validators, indexes).
// GENERATED from backend/src/models by `npm run db:script` – do not edit by hand.
// Run: mongosh "<MONGODB_URI>" docs/database/init.mongo.js
// Safe to run twice: existing collections get their validator updated (collMod).

const existing = db.getCollectionNames()
function ensureCollection(name, schema) {
  const validator = { $jsonSchema: schema }
  if (existing.includes(name)) db.runCommand({ collMod: name, validator, validationLevel: 'moderate' })
  else db.createCollection(name, { validator, validationLevel: 'moderate' })
}

// ── alerts (model Alert) ──
ensureCollection("alerts", {
  "bsonType": "object",
  "properties": {
    "farm_id": {
      "bsonType": "objectId"
    },
    "zone_id": {
      "bsonType": ["objectId", "null"]
    },
    "house_id": {
      "bsonType": ["objectId", "null"]
    },
    "node_id": {
      "bsonType": ["objectId", "null"]
    },
    "event_id": {
      "bsonType": ["string", "null"]
    },
    "incident_key": {
      "bsonType": ["string", "null"]
    },
    "type": {
      "bsonType": "string",
      "enum": ["THRESHOLD_BREACH", "NODE_OFFLINE", "SPEAKER_FAILURE", "MISTING_INEFFECTIVE", "NOISE_ANOMALY", "UNEXPECTED_RESTART", "LOW_RETURN_RATE", "EDGE_AI_DEGRADED", "SENSOR_FAULT", "RS485_BUS_FAILURE", "SENSOR_ANOMALY", "FORECAST_BREACH", "MAINTENANCE_DUE", "ACTUATOR_FAULT", "CONFIG_MISMATCH"]
    },
    "severity": {
      "bsonType": "string",
      "enum": ["CRITICAL", "HIGH", "MEDIUM", "LOW"]
    },
    "title": {
      "bsonType": "string"
    },
    "message": {
      "bsonType": "string"
    },
    "snapshot_url": {
      "bsonType": ["string", "null"]
    },
    "metadata": {},
    "details": {},
    "status": {
      "bsonType": ["string", "null"],
      "enum": ["ACTIVE", "ACKNOWLEDGED", "DISMISSED", "RESOLVED", null]
    },
    "previous_status": {
      "bsonType": ["string", "null"],
      "enum": ["ACTIVE", "ACKNOWLEDGED", null]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "last_seen_at": {
      "bsonType": ["date", "null"]
    },
    "occurrence_count": {
      "bsonType": ["number", "null"]
    },
    "acknowledged_at": {
      "bsonType": ["date", "null"]
    },
    "resolved_at": {
      "bsonType": ["date", "null"]
    },
    "acknowledged_by": {
      "bsonType": ["objectId", "null"]
    },
    "acknowledgement_note": {
      "bsonType": ["string", "null"]
    },
    "renotified_at": {
      "bsonType": ["date", "null"]
    },
    "expert_reminded_at": {
      "bsonType": ["date", "null"]
    },
    "expert_verdict": {
      "bsonType": ["object", "null"],
      "properties": {
        "result": {
          "bsonType": "string",
          "enum": ["CONFIRMED", "REJECTED"]
        },
        "note": {
          "bsonType": ["string", "null"]
        },
        "by": {
          "bsonType": "objectId"
        },
        "role": {
          "bsonType": ["string", "null"],
          "enum": ["DOMAIN_EXPERT", "FARM_OWNER", null]
        },
        "at": {
          "bsonType": "date"
        }
      },
      "required": ["result", "by", "at"]
    },
    "routing": {
      "bsonType": ["object", "null"],
      "properties": {
        "technician_id": {
          "bsonType": ["objectId", "null"]
        },
        "owners_notified": {
          "bsonType": "bool"
        }
      },
      "required": ["owners_notified"]
    },
    "escalated_at": {
      "bsonType": ["date", "null"]
    },
    "site_cause": {
      "bsonType": ["object", "null"],
      "properties": {
        "cause": {
          "bsonType": "string",
          "enum": ["WATER", "NOZZLE", "PUMP", "FAN", "DOOR", "SENSOR", "SPEAKER", "OTHER"]
        },
        "photos": {
          "bsonType": ["array", "null"],
          "items": {
            "bsonType": "string"
          }
        },
        "by": {
          "bsonType": "objectId"
        },
        "at": {
          "bsonType": "date"
        }
      },
      "required": ["cause", "by", "at"]
    },
    "onsite_checks": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "technician_id": {
            "bsonType": "objectId"
          },
          "requested_at": {
            "bsonType": "date"
          },
          "observation": {
            "bsonType": ["string", "null"],
            "enum": ["BIRDS_DISTURBED", "WORK_OR_PEOPLE_NEARBY", "RAIN", "SENSOR_DIRTY_OR_FAULTY", "NOTHING_UNUSUAL", "OTHER", null]
          },
          "note": {
            "bsonType": ["string", "null"]
          },
          "photo": {
            "bsonType": ["string", "null"]
          },
          "answered_by": {
            "bsonType": ["objectId", "null"]
          },
          "answered_at": {
            "bsonType": ["date", "null"]
          }
        },
        "required": ["technician_id", "requested_at"]
      }
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["farm_id", "type", "severity", "title", "message"]
})
db.getCollection("alerts").createIndex({"farm_id":1,"zone_id":1,"node_id":1,"type":1,"status":1})
db.getCollection("alerts").createIndex({"incident_key":1}, {"unique":true,"partialFilterExpression":{"incident_key":{"$type":"string"},"status":{"$in":["ACTIVE","ACKNOWLEDGED","DISMISSED"]}}})
db.getCollection("alerts").createIndex({"house_id":1,"type":1,"status":1}, {"partialFilterExpression":{"house_id":{"$exists":true}}})
db.getCollection("alerts").createIndex({"node_id":1,"event_id":1}, {"unique":true,"partialFilterExpression":{"event_id":{"$type":"string"}}})
db.getCollection("alerts").createIndex({"resolved_at":1}, {"expireAfterSeconds":15552000})
db.getCollection("alerts").createIndex({"status":1,"routing.owners_notified":1,"created_at":1}, {"partialFilterExpression":{"routing.owners_notified":false}})

// ── audiotracks (model AudioTrack) ──
ensureCollection("audiotracks", {
  "bsonType": "object",
  "properties": {
    "node_id": {
      "bsonType": "objectId"
    },
    "track_number": {
      "bsonType": "number"
    },
    "display_name": {
      "bsonType": "string"
    },
    "file_key": {
      "bsonType": "string"
    },
    "file_size_bytes": {
      "bsonType": "number"
    },
    "synced_to_sd": {
      "bsonType": ["bool", "null"]
    },
    "uploaded_by": {
      "bsonType": "objectId"
    },
    "uploaded_at": {
      "bsonType": ["date", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["node_id", "track_number", "display_name", "file_key", "file_size_bytes", "uploaded_by"]
})
db.getCollection("audiotracks").createIndex({"node_id":1,"track_number":1}, {"unique":true})

// ── auditlogs (model AuditLog) ──
ensureCollection("auditlogs", {
  "bsonType": "object",
  "properties": {
    "actor_id": {
      "bsonType": ["objectId", "null"]
    },
    "actor_role": {
      "bsonType": ["string", "null"],
      "enum": ["ADMIN", "FARM_OWNER", "DOMAIN_EXPERT", "FARM_TECHNICIAN", "TECHNICIAN", null]
    },
    "farm_id": {
      "bsonType": ["objectId", "null"]
    },
    "action": {
      "bsonType": "string"
    },
    "target_type": {
      "bsonType": "string"
    },
    "target_id": {
      "bsonType": ["objectId", "null"]
    },
    "metadata": {},
    "before": {},
    "after": {},
    "source_ip": {
      "bsonType": ["string", "null"]
    },
    "client": {
      "bsonType": ["string", "null"]
    },
    "correlation_id": {
      "bsonType": ["string", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["action", "target_type"]
})
db.getCollection("auditlogs").createIndex({"target_type":1,"target_id":1})
db.getCollection("auditlogs").createIndex({"actor_id":1,"created_at":-1})
db.getCollection("auditlogs").createIndex({"created_at":-1})
db.getCollection("auditlogs").createIndex({"action":1,"created_at":-1})
db.getCollection("auditlogs").createIndex({"farm_id":1,"created_at":-1})

// ── birdcountbuckets (model BirdCountBucket) ──
ensureCollection("birdcountbuckets", {
  "bsonType": "object",
  "properties": {
    "camera_node_id": {
      "bsonType": "objectId"
    },
    "house_id": {
      "bsonType": "objectId"
    },
    "bucket_start": {
      "bsonType": "date"
    },
    "entry_count": {
      "bsonType": "number"
    },
    "exit_count": {
      "bsonType": "number"
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["camera_node_id", "house_id", "bucket_start", "entry_count", "exit_count"]
})
db.getCollection("birdcountbuckets").createIndex({"camera_node_id":1,"bucket_start":1}, {"unique":true})
db.getCollection("birdcountbuckets").createIndex({"house_id":1,"bucket_start":-1})
db.getCollection("birdcountbuckets").createIndex({"bucket_start":1}, {"expireAfterSeconds":7776000})

// ── birdcountrecords (model BirdCountRecord) ──
ensureCollection("birdcountrecords", {
  "bsonType": "object",
  "properties": {
    "camera_node_id": {
      "bsonType": "objectId"
    },
    "house_id": {
      "bsonType": "objectId"
    },
    "timestamp": {
      "bsonType": "date"
    },
    "session_date": {
      "bsonType": "string"
    },
    "session_type": {
      "bsonType": "string",
      "enum": ["MORNING_EXIT", "EVENING_ENTRY"]
    },
    "entry_count": {
      "bsonType": ["number", "null"]
    },
    "exit_count": {
      "bsonType": ["number", "null"]
    },
    "confidence_avg": {
      "bsonType": ["number", "null"]
    },
    "window_start": {
      "bsonType": ["string", "null"]
    },
    "window_end": {
      "bsonType": ["string", "null"]
    },
    "computed_at": {
      "bsonType": ["date", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["camera_node_id", "house_id", "timestamp", "session_date", "session_type"]
})
db.getCollection("birdcountrecords").createIndex({"house_id":1,"session_date":1})
db.getCollection("birdcountrecords").createIndex({"camera_node_id":1,"session_type":1,"session_date":1}, {"unique":true})

// ── cameranodes (model CameraNode) ──
ensureCollection("cameranodes", {
  "bsonType": "object",
  "properties": {
    "device_id": {
      "bsonType": "string"
    },
    "house_id": {
      "bsonType": "objectId"
    },
    "rtsp_url": {
      "bsonType": ["string", "null"]
    },
    "camera_source": {
      "bsonType": ["object", "null"],
      "properties": {
        "host": {
          "bsonType": "string"
        },
        "port": {
          "bsonType": "number"
        },
        "username": {
          "bsonType": ["string", "null"]
        },
        "path": {
          "bsonType": "string"
        },
        "password_encrypted": {
          "bsonType": ["string", "null"]
        },
        "version": {
          "bsonType": "number"
        },
        "updated_at": {
          "bsonType": "date"
        },
        "updated_by": {
          "bsonType": ["objectId", "null"]
        }
      },
      "required": ["host", "port", "path", "version", "updated_at"]
    },
    "camera_status": {
      "bsonType": ["string", "null"],
      "enum": ["OK", "NO_SOURCE", "AUTH_FAILED", "UNREACHABLE", "NO_FRAMES", null]
    },
    "camera_status_at": {
      "bsonType": ["date", "null"]
    },
    "status": {
      "bsonType": ["string", "null"],
      "enum": ["PENDING", "ONLINE", "OFFLINE", null]
    },
    "last_heartbeat": {
      "bsonType": ["date", "null"]
    },
    "model_version": {
      "bsonType": ["string", "null"]
    },
    "fps": {
      "bsonType": ["number", "null"]
    },
    "registered_at": {
      "bsonType": ["date", "null"]
    },
    "registered_by": {
      "bsonType": ["objectId", "null"]
    },
    "simulated": {
      "bsonType": ["bool", "null"]
    },
    "activation_overdue_at": {
      "bsonType": ["date", "null"]
    },
    "decommissioned_at": {
      "bsonType": ["date", "null"]
    },
    "decommission_reason": {
      "bsonType": ["string", "null"]
    },
    "replaced_by": {
      "bsonType": ["objectId", "null"]
    },
    "counting_ring": {
      "bsonType": ["object", "null"],
      "properties": {
        "points": {
          "bsonType": "array",
          "items": {
            "bsonType": "array",
            "items": {
              "bsonType": "number"
            }
          }
        },
        "into_ring_is_exit": {
          "bsonType": "bool"
        },
        "updated_at": {
          "bsonType": "date"
        },
        "updated_by": {
          "bsonType": "objectId"
        }
      },
      "required": ["points", "into_ring_is_exit", "updated_at", "updated_by"]
    },
    "counting_rings": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "points": {
            "bsonType": "array",
            "items": {
              "bsonType": "array",
              "items": {
                "bsonType": "number"
              }
            }
          },
          "into_ring_is_exit": {
            "bsonType": "bool"
          }
        },
        "required": ["points", "into_ring_is_exit"]
      }
    },
    "default_rings": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "points": {
            "bsonType": "array",
            "items": {
              "bsonType": "array",
              "items": {
                "bsonType": "number"
              }
            }
          },
          "into_ring_is_exit": {
            "bsonType": "bool"
          }
        },
        "required": ["points", "into_ring_is_exit"]
      }
    },
    "counting_ring_history": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "changed_by": {
            "bsonType": ["objectId", "null"]
          },
          "changed_by_role": {
            "bsonType": ["string", "null"]
          },
          "changed_at": {
            "bsonType": ["date", "null"]
          },
          "old_value": {},
          "new_value": {},
          "_id": {
            "bsonType": ["objectId", "null"]
          }
        }
      }
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["device_id", "house_id"]
})
db.getCollection("cameranodes").createIndex({"device_id":1}, {"unique":true})
db.getCollection("cameranodes").createIndex({"status":1,"last_heartbeat":1})
db.getCollection("cameranodes").createIndex({"house_id":1})
db.getCollection("cameranodes").createIndex({"status":1,"registered_at":1})

// ── coefficientproposals (model CoefficientProposal) ──
ensureCollection("coefficientproposals", {
  "bsonType": "object",
  "properties": {
    "zone_id": {
      "bsonType": "objectId"
    },
    "farm_id": {
      "bsonType": "objectId"
    },
    "submitted_by": {
      "bsonType": ["objectId", "null"]
    },
    "source": {
      "bsonType": ["string", "null"],
      "enum": ["OWNER", "SWITCHING_REVIEW", null]
    },
    "review_date": {
      "bsonType": ["string", "null"]
    },
    "suggested_values": {},
    "current_values": {},
    "predicted": {},
    "status": {
      "bsonType": ["string", "null"],
      "enum": ["PROPOSED", "APPROVED", "REJECTED", "SUPERSEDED", null]
    },
    "note": {
      "bsonType": ["string", "null"]
    },
    "decided_by": {
      "bsonType": ["objectId", "null"]
    },
    "decided_at": {
      "bsonType": ["date", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "updated_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["zone_id", "farm_id", "suggested_values", "current_values"]
})
db.getCollection("coefficientproposals").createIndex({"zone_id":1,"status":1})
db.getCollection("coefficientproposals").createIndex({"zone_id":1}, {"unique":true,"partialFilterExpression":{"status":"PROPOSED"}})
db.getCollection("coefficientproposals").createIndex({"farm_id":1,"created_at":-1})

// ── configprofiles (model ConfigProfile) ──
ensureCollection("configprofiles", {
  "bsonType": "object",
  "properties": {
    "farm_id": {
      "bsonType": "objectId"
    },
    "author_id": {
      "bsonType": "objectId"
    },
    "name": {
      "bsonType": "string"
    },
    "stage": {
      "bsonType": ["string", "null"],
      "enum": ["ATTRACTING", "OCCUPIED", null]
    },
    "thresholds": {},
    "fuzzy_tuning": {},
    "detection_tuning": {},
    "speaker_schedule": {},
    "status": {
      "bsonType": ["string", "null"],
      "enum": ["DRAFT", "APPROVED", "ARCHIVED", null]
    },
    "approved_by": {
      "bsonType": ["objectId", "null"]
    },
    "approved_at": {
      "bsonType": ["date", "null"]
    },
    "archived_at": {
      "bsonType": ["date", "null"]
    },
    "applications": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "house_ids": {
            "bsonType": ["array", "null"],
            "items": {
              "bsonType": "objectId"
            }
          },
          "zone_count": {
            "bsonType": "number"
          },
          "applied_by": {
            "bsonType": "objectId"
          },
          "applied_at": {
            "bsonType": "date"
          }
        },
        "required": ["zone_count", "applied_by", "applied_at"]
      }
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "updated_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["farm_id", "author_id", "name"]
})
db.getCollection("configprofiles").createIndex({"farm_id":1,"status":1})

// ── farms (model Farm) ──
ensureCollection("farms", {
  "bsonType": "object",
  "properties": {
    "name": {
      "bsonType": "string"
    },
    "address": {
      "bsonType": "string"
    },
    "coordinates": {
      "bsonType": ["object", "null"],
      "properties": {
        "lat": {
          "bsonType": ["number", "null"]
        },
        "lng": {
          "bsonType": ["number", "null"]
        }
      }
    },
    "owner_id": {
      "bsonType": "objectId"
    },
    "members": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "user_id": {
            "bsonType": ["objectId", "null"]
          },
          "is_primary": {
            "bsonType": ["bool", "null"]
          },
          "role": {
            "bsonType": ["string", "null"],
            "enum": ["FARM_OWNER", "DOMAIN_EXPERT", "FARM_TECHNICIAN", null]
          },
          "joined_at": {
            "bsonType": ["date", "null"]
          },
          "_id": {
            "bsonType": ["objectId", "null"]
          }
        }
      }
    },
    "is_deleted": {
      "bsonType": ["bool", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "updated_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["name", "address", "owner_id"]
})
db.getCollection("farms").createIndex({"owner_id":1})
db.getCollection("farms").createIndex({"members.user_id":1})

// ── firmwareimages (model FirmwareImage) ──
ensureCollection("firmwareimages", {
  "bsonType": "object",
  "properties": {
    "version": {
      "bsonType": "string"
    },
    "object_key": {
      "bsonType": "string"
    },
    "size": {
      "bsonType": "number"
    },
    "sha256": {
      "bsonType": "string"
    },
    "app_size": {
      "bsonType": "number"
    },
    "app_sha256": {
      "bsonType": "string"
    },
    "note": {
      "bsonType": ["string", "null"]
    },
    "uploaded_by": {
      "bsonType": "objectId"
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["version", "object_key", "size", "sha256", "app_size", "app_sha256", "uploaded_by"]
})
db.getCollection("firmwareimages").createIndex({"version":1}, {"unique":true})

// ── firmwarerollouts (model FirmwareRollout) ──
ensureCollection("firmwarerollouts", {
  "bsonType": "object",
  "properties": {
    "image_id": {
      "bsonType": "objectId"
    },
    "version": {
      "bsonType": "string"
    },
    "status": {
      "bsonType": ["string", "null"],
      "enum": ["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED", null]
    },
    "paused_reason": {
      "bsonType": ["string", "null"],
      "enum": ["FAILURE", "ADMIN", null]
    },
    "note": {
      "bsonType": ["string", "null"]
    },
    "targets": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "node_id": {
            "bsonType": "objectId"
          },
          "device_id": {
            "bsonType": "string"
          },
          "from_version": {
            "bsonType": "string"
          },
          "state": {
            "bsonType": ["string", "null"],
            "enum": ["QUEUED", "SENT", "SUCCEEDED", "FAILED", "CANCELLED", "SKIPPED", null]
          },
          "attempts": {
            "bsonType": ["number", "null"]
          },
          "sent_at": {
            "bsonType": ["date", "null"]
          },
          "finished_at": {
            "bsonType": ["date", "null"]
          },
          "reason": {
            "bsonType": ["string", "null"]
          },
          "token_hash": {
            "bsonType": ["string", "null"]
          },
          "token_expires_at": {
            "bsonType": ["date", "null"]
          }
        },
        "required": ["node_id", "device_id", "from_version"]
      }
    },
    "created_by": {
      "bsonType": "objectId"
    },
    "finished_at": {
      "bsonType": ["date", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "updated_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["image_id", "version", "created_by"]
})
db.getCollection("firmwarerollouts").createIndex({"targets.node_id":1,"status":1})
db.getCollection("firmwarerollouts").createIndex({"targets.token_hash":1}, {"sparse":true})

// ── harvestbatches (model HarvestBatch) ──
ensureCollection("harvestbatches", {
  "bsonType": "object",
  "properties": {
    "farm_id": {
      "bsonType": "objectId"
    },
    "zone_id": {
      "bsonType": "objectId"
    },
    "created_by": {
      "bsonType": "objectId"
    },
    "trace_code": {
      "bsonType": "string"
    },
    "harvest_date": {
      "bsonType": "date"
    },
    "nest_count": {
      "bsonType": "number"
    },
    "weight_grams": {
      "bsonType": "number"
    },
    "nest_type": {
      "bsonType": "string",
      "enum": ["RAW", "CLEANED", "PREMIUM"]
    },
    "product_images": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "string"
      }
    },
    "photo_object_key": {
      "bsonType": ["string", "null"]
    },
    "env_snapshot": {
      "bsonType": ["object", "null"],
      "properties": {
        "avg_temperature": {
          "bsonType": ["number", "null"]
        },
        "avg_humidity": {
          "bsonType": ["number", "null"]
        },
        "avg_light_lux": {
          "bsonType": ["number", "null"]
        },
        "avg_nh3_ppm": {
          "bsonType": ["number", "null"]
        },
        "avg_co2_ppm": {
          "bsonType": ["number", "null"]
        },
        "telemetry_range": {
          "bsonType": ["object", "null"],
          "properties": {
            "from": {
              "bsonType": ["date", "null"]
            },
            "to": {
              "bsonType": ["date", "null"]
            }
          }
        },
        "insufficient_data": {
          "bsonType": ["bool", "null"]
        }
      }
    },
    "flock_snapshot": {
      "bsonType": ["object", "null"],
      "properties": {
        "avg_return_rate_30d": {
          "bsonType": ["number", "null"]
        },
        "estimated_population": {
          "bsonType": ["number", "null"]
        }
      }
    },
    "status": {
      "bsonType": ["string", "null"],
      "enum": ["DRAFT", "CONFIRMED", null]
    },
    "confirmed_by": {
      "bsonType": ["objectId", "null"]
    },
    "confirmed_at": {
      "bsonType": ["date", "null"]
    },
    "is_deleted": {
      "bsonType": ["bool", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "updated_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["farm_id", "zone_id", "created_by", "trace_code", "harvest_date", "nest_count", "weight_grams", "nest_type"]
})
db.getCollection("harvestbatches").createIndex({"trace_code":1}, {"unique":true})
db.getCollection("harvestbatches").createIndex({"farm_id":1,"harvest_date":-1})

// ── harvestcycles (model HarvestCycle) ──
ensureCollection("harvestcycles", {
  "bsonType": "object",
  "properties": {
    "farm_id": {
      "bsonType": "objectId"
    },
    "house_id": {
      "bsonType": "objectId"
    },
    "zone_id": {
      "bsonType": "objectId"
    },
    "start_date": {
      "bsonType": "date"
    },
    "end_date": {
      "bsonType": ["date", "null"]
    },
    "status": {
      "bsonType": "string",
      "enum": ["OPEN", "CLOSED", "CONCLUDED"]
    },
    "closing_harvest": {
      "bsonType": ["object", "null"],
      "properties": {
        "date": {
          "bsonType": "string"
        },
        "batch_ids": {
          "bsonType": ["array", "null"],
          "items": {
            "bsonType": "objectId"
          }
        },
        "nest_count": {
          "bsonType": "number"
        },
        "weight_grams": {
          "bsonType": "number"
        }
      },
      "required": ["date", "nest_count", "weight_grams"]
    },
    "comparison": {
      "bsonType": ["object", "null"],
      "properties": {
        "previous": {
          "bsonType": ["object", "null"],
          "properties": {
            "cycle_id": {
              "bsonType": ["objectId", "null"]
            },
            "nest_count": {
              "bsonType": ["number", "null"]
            },
            "weight_grams": {
              "bsonType": ["number", "null"]
            },
            "nest_count_change_pct": {
              "bsonType": ["number", "null"]
            },
            "weight_change_pct": {
              "bsonType": ["number", "null"]
            },
            "reason": {
              "bsonType": ["string", "null"]
            }
          }
        },
        "same_period_last_year": {
          "bsonType": ["object", "null"],
          "properties": {
            "cycle_id": {
              "bsonType": ["objectId", "null"]
            },
            "nest_count": {
              "bsonType": ["number", "null"]
            },
            "weight_grams": {
              "bsonType": ["number", "null"]
            },
            "nest_count_change_pct": {
              "bsonType": ["number", "null"]
            },
            "weight_change_pct": {
              "bsonType": ["number", "null"]
            },
            "reason": {
              "bsonType": ["string", "null"]
            }
          }
        }
      }
    },
    "health": {
      "bsonType": ["object", "null"],
      "properties": {
        "good_days_pct": {
          "bsonType": ["number", "null"]
        },
        "return_rate_avg": {
          "bsonType": ["number", "null"]
        },
        "time_in_range_pct": {
          "bsonType": ["number", "null"]
        }
      }
    },
    "completeness_pct": {
      "bsonType": ["number", "null"]
    },
    "incomplete": {
      "bsonType": ["bool", "null"]
    },
    "expert_reminded_at": {
      "bsonType": ["date", "null"]
    },
    "conclusion": {
      "bsonType": ["object", "null"],
      "properties": {
        "text": {
          "bsonType": "string"
        },
        "recommendations": {
          "bsonType": ["string", "null"]
        },
        "by": {
          "bsonType": "objectId"
        },
        "role": {
          "bsonType": "string",
          "enum": ["DOMAIN_EXPERT", "FARM_OWNER"]
        },
        "at": {
          "bsonType": "date"
        }
      },
      "required": ["text", "by", "role", "at"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "updated_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["farm_id", "house_id", "zone_id", "start_date", "status"]
})
db.getCollection("harvestcycles").createIndex({"zone_id":1,"start_date":1}, {"unique":true})
db.getCollection("harvestcycles").createIndex({"house_id":1,"end_date":-1})

// ── househealthdays (model HouseHealthDay) ──
ensureCollection("househealthdays", {
  "bsonType": "object",
  "properties": {
    "house_id": {
      "bsonType": "objectId"
    },
    "farm_id": {
      "bsonType": "objectId"
    },
    "date": {
      "bsonType": "string"
    },
    "indicators": {
      "bsonType": ["object", "null"],
      "properties": {
        "environment": {
          "bsonType": ["object", "null"],
          "properties": {
            "value": {
              "bsonType": ["number", "null"]
            },
            "level": {
              "bsonType": ["string", "null"],
              "enum": ["NORMAL", "SLIGHT", "CLEAR", null]
            },
            "details": {}
          }
        },
        "air": {
          "bsonType": ["object", "null"],
          "properties": {
            "value": {
              "bsonType": ["number", "null"]
            },
            "level": {
              "bsonType": ["string", "null"],
              "enum": ["NORMAL", "SLIGHT", "CLEAR", null]
            },
            "details": {}
          }
        },
        "flock": {
          "bsonType": ["object", "null"],
          "properties": {
            "value": {
              "bsonType": ["number", "null"]
            },
            "level": {
              "bsonType": ["string", "null"],
              "enum": ["NORMAL", "SLIGHT", "CLEAR", null]
            },
            "details": {}
          }
        },
        "noise": {
          "bsonType": ["object", "null"],
          "properties": {
            "value": {
              "bsonType": ["number", "null"]
            },
            "level": {
              "bsonType": ["string", "null"],
              "enum": ["NORMAL", "SLIGHT", "CLEAR", null]
            },
            "details": {}
          }
        }
      }
    },
    "completeness": {
      "bsonType": ["object", "null"],
      "properties": {
        "environment": {
          "bsonType": ["bool", "null"]
        },
        "air": {
          "bsonType": ["bool", "null"]
        },
        "flock": {
          "bsonType": ["bool", "null"]
        },
        "noise": {
          "bsonType": ["bool", "null"]
        }
      }
    },
    "current_status": {
      "bsonType": "string",
      "enum": ["GOOD", "WATCH", "ACTION", "INSUFFICIENT_DATA"]
    },
    "current_reasons": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "code": {
            "bsonType": "string",
            "enum": ["ALL_NORMAL", "MISSING_DATA", "NOT_ASSESSED", "ENV_IN_RANGE", "AIR_OVER_LIMIT", "FLOCK_DROP", "FLOCK_NO_BASELINE", "NOISE_EPISODES", "WEATHER_UNAVAILABLE", "RAIN_DOWNGRADE"]
          },
          "source": {
            "bsonType": ["string", "null"],
            "enum": ["environment", "air", "flock", "noise", null]
          },
          "level": {
            "bsonType": ["string", "null"],
            "enum": ["SLIGHT", "CLEAR", null]
          },
          "values": {}
        },
        "required": ["code"]
      }
    },
    "evidence": {
      "bsonType": ["object", "null"],
      "properties": {
        "noise_alert_ids": {
          "bsonType": ["array", "null"],
          "items": {
            "bsonType": "objectId"
          }
        }
      }
    },
    "weather": {},
    "computed_at": {
      "bsonType": "date"
    },
    "ratings": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "by": {
            "bsonType": "objectId"
          },
          "role": {
            "bsonType": "string",
            "enum": ["FARM_OWNER", "FARM_TECHNICIAN", "DOMAIN_EXPERT"]
          },
          "outcome": {
            "bsonType": "string",
            "enum": ["RATED", "SKIPPED"]
          },
          "rating": {
            "bsonType": ["string", "null"],
            "enum": ["GOOD", "WATCH", "ACTION", null]
          },
          "note": {
            "bsonType": ["string", "null"]
          },
          "at": {
            "bsonType": "date"
          },
          "snapshot": {
            "bsonType": ["object", "null"],
            "properties": {
              "status": {
                "bsonType": "string",
                "enum": ["GOOD", "WATCH", "ACTION", "INSUFFICIENT_DATA"]
              },
              "reasons": {
                "bsonType": ["array", "null"],
                "items": {
                  "bsonType": "object",
                  "properties": {
                    "code": {
                      "bsonType": "string",
                      "enum": ["ALL_NORMAL", "MISSING_DATA", "NOT_ASSESSED", "ENV_IN_RANGE", "AIR_OVER_LIMIT", "FLOCK_DROP", "FLOCK_NO_BASELINE", "NOISE_EPISODES", "WEATHER_UNAVAILABLE", "RAIN_DOWNGRADE"]
                    },
                    "source": {
                      "bsonType": ["string", "null"],
                      "enum": ["environment", "air", "flock", "noise", null]
                    },
                    "level": {
                      "bsonType": ["string", "null"],
                      "enum": ["SLIGHT", "CLEAR", null]
                    },
                    "values": {}
                  },
                  "required": ["code"]
                }
              },
              "levels": {
                "bsonType": ["object", "null"],
                "properties": {
                  "environment": {
                    "bsonType": ["string", "null"],
                    "enum": ["NORMAL", "SLIGHT", "CLEAR", null]
                  },
                  "air": {
                    "bsonType": ["string", "null"],
                    "enum": ["NORMAL", "SLIGHT", "CLEAR", null]
                  },
                  "flock": {
                    "bsonType": ["string", "null"],
                    "enum": ["NORMAL", "SLIGHT", "CLEAR", null]
                  },
                  "noise": {
                    "bsonType": ["string", "null"],
                    "enum": ["NORMAL", "SLIGHT", "CLEAR", null]
                  }
                }
              }
            },
            "required": ["status"]
          },
          "_id": {
            "bsonType": ["objectId", "null"]
          }
        },
        "required": ["by", "role", "outcome", "at"]
      }
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["house_id", "farm_id", "date", "current_status", "computed_at"]
})
db.getCollection("househealthdays").createIndex({"house_id":1,"date":1}, {"unique":true})
db.getCollection("househealthdays").createIndex({"farm_id":1,"date":1})

// ── househealthreports (model HouseHealthReport) ──
ensureCollection("househealthreports", {
  "bsonType": "object",
  "properties": {
    "house_id": {
      "bsonType": "objectId"
    },
    "farm_id": {
      "bsonType": "objectId"
    },
    "kind": {
      "bsonType": "string",
      "enum": ["DAILY", "WEEKLY", "MONTHLY", "CUSTOM"]
    },
    "period_start": {
      "bsonType": "string"
    },
    "period_end": {
      "bsonType": "string"
    },
    "generated_at": {
      "bsonType": "date"
    },
    "expert_reminded_at": {
      "bsonType": ["date", "null"]
    },
    "house_metrics": {},
    "zone_sections": {
      "bsonType": ["array", "null"],
      "items": {}
    },
    "expert_conclusion": {
      "bsonType": ["object", "null"],
      "properties": {
        "text": {
          "bsonType": "string"
        },
        "by": {
          "bsonType": "objectId"
        },
        "at": {
          "bsonType": "date"
        },
        "edited_at": {
          "bsonType": ["date", "null"]
        }
      },
      "required": ["text", "by", "at"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["house_id", "farm_id", "kind", "period_start", "period_end", "generated_at", "house_metrics"]
})
db.getCollection("househealthreports").createIndex({"house_id":1,"kind":1,"period_start":1,"period_end":1}, {"unique":true})
db.getCollection("househealthreports").createIndex({"house_id":1,"period_end":-1})
db.getCollection("househealthreports").createIndex({"farm_id":1,"period_end":-1})

// ── houses (model House) ──
ensureCollection("houses", {
  "bsonType": "object",
  "properties": {
    "farm_id": {
      "bsonType": "objectId"
    },
    "name": {
      "bsonType": "string"
    },
    "floors": {
      "bsonType": ["number", "null"]
    },
    "description": {
      "bsonType": ["string", "null"]
    },
    "is_deleted": {
      "bsonType": ["bool", "null"]
    },
    "deleted_at": {
      "bsonType": ["date", "null"]
    },
    "deleted_by": {
      "bsonType": ["objectId", "null"]
    },
    "weather_rules": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "metric": {
            "bsonType": "string",
            "enum": ["temperature", "humidity", "rain"]
          },
          "min": {
            "bsonType": "number"
          },
          "offset_pct": {
            "bsonType": "number"
          },
          "duration_min": {
            "bsonType": "number"
          },
          "active": {
            "bsonType": ["bool", "null"]
          },
          "_id": {
            "bsonType": ["objectId", "null"]
          }
        },
        "required": ["metric", "min", "offset_pct", "duration_min"]
      }
    },
    "weather_rules_proposal": {
      "bsonType": ["object", "null"],
      "properties": {
        "rules": {},
        "proposed_by": {
          "bsonType": "objectId"
        },
        "proposed_at": {
          "bsonType": "date"
        }
      },
      "required": ["rules", "proposed_by", "proposed_at"]
    },
    "weather_rules_history": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "changed_by": {
            "bsonType": ["objectId", "null"]
          },
          "changed_by_role": {
            "bsonType": ["string", "null"]
          },
          "changed_at": {
            "bsonType": ["date", "null"]
          },
          "old_values": {},
          "new_values": {}
        }
      }
    },
    "bird_count_tuning": {
      "bsonType": ["object", "null"],
      "properties": {
        "return_rate_drop_pct": {
          "bsonType": ["number", "null"]
        }
      }
    },
    "bird_count_tuning_history": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "changed_by": {
            "bsonType": ["objectId", "null"]
          },
          "changed_by_role": {
            "bsonType": ["string", "null"]
          },
          "changed_at": {
            "bsonType": ["date", "null"]
          },
          "old_values": {},
          "new_values": {},
          "_id": {
            "bsonType": ["objectId", "null"]
          }
        }
      }
    },
    "counting_schedule": {},
    "counting_schedule_history": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "schedule": {},
          "effective_from": {
            "bsonType": "string"
          },
          "changed_by": {
            "bsonType": "objectId"
          },
          "changed_by_role": {
            "bsonType": "string"
          },
          "changed_at": {
            "bsonType": "date"
          }
        },
        "required": ["schedule", "effective_from", "changed_by", "changed_by_role", "changed_at"]
      }
    },
    "last_session_check": {
      "bsonType": ["string", "null"]
    },
    "health_levels": {
      "bsonType": ["object", "null"],
      "properties": {
        "in_range_slight_pct": {
          "bsonType": ["number", "null"]
        },
        "in_range_clear_pct": {
          "bsonType": ["number", "null"]
        },
        "air_slight_h": {
          "bsonType": ["number", "null"]
        },
        "air_clear_h": {
          "bsonType": ["number", "null"]
        },
        "noise_slight": {
          "bsonType": ["number", "null"]
        },
        "noise_clear": {
          "bsonType": ["number", "null"]
        }
      }
    },
    "stage": {
      "bsonType": ["string", "null"],
      "enum": ["ATTRACTING", "OCCUPIED", null]
    },
    "stage_history": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "stage": {
            "bsonType": "string",
            "enum": ["ATTRACTING", "OCCUPIED"]
          },
          "changed_by": {
            "bsonType": "objectId"
          },
          "changed_by_role": {
            "bsonType": "string"
          },
          "changed_at": {
            "bsonType": "date"
          }
        },
        "required": ["stage", "changed_by", "changed_by_role", "changed_at"]
      }
    },
    "technicians": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "user_id": {
            "bsonType": "objectId"
          },
          "primary": {
            "bsonType": ["bool", "null"]
          }
        },
        "required": ["user_id"]
      }
    },
    "roster": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "technician_id": {
            "bsonType": "objectId"
          },
          "role": {
            "bsonType": "string",
            "enum": ["PRIMARY", "BACKUP"]
          },
          "weekdays": {
            "bsonType": ["array", "null"],
            "items": {
              "bsonType": "number"
            }
          },
          "start": {
            "bsonType": "string"
          },
          "end": {
            "bsonType": "string"
          }
        },
        "required": ["technician_id", "role", "start", "end"]
      }
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "updated_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["farm_id", "name"]
})
db.getCollection("houses").createIndex({"technicians.user_id":1})
db.getCollection("houses").createIndex({"farm_id":1})

// ── installationplans (model InstallationPlan) ──
ensureCollection("installationplans", {
  "bsonType": "object",
  "properties": {
    "farm_id": {
      "bsonType": "objectId"
    },
    "house_id": {
      "bsonType": "objectId"
    },
    "created_by": {
      "bsonType": "objectId"
    },
    "status": {
      "bsonType": ["string", "null"],
      "enum": ["DRAFT", "SUBMITTED", "ALLOCATED", "INSTALLING", "COMMISSIONED", "CANCELLED", null]
    },
    "note": {
      "bsonType": ["string", "null"]
    },
    "return_reason": {
      "bsonType": ["string", "null"]
    },
    "cancel_reason": {
      "bsonType": ["string", "null"]
    },
    "extra_checklist": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "string"
      }
    },
    "skip_checklist": {
      "bsonType": ["object", "null"],
      "properties": {
        "SENSOR": {
          "bsonType": ["array", "null"],
          "items": {
            "bsonType": "number"
          }
        },
        "CAMERA": {
          "bsonType": ["array", "null"],
          "items": {
            "bsonType": "number"
          }
        }
      }
    },
    "devices": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "kind": {
            "bsonType": "string",
            "enum": ["SENSOR", "CAMERA"]
          },
          "zone_id": {
            "bsonType": ["objectId", "null"]
          },
          "provisioned_device_id": {
            "bsonType": ["objectId", "null"]
          },
          "work_order_id": {
            "bsonType": ["objectId", "null"]
          },
          "node_id": {
            "bsonType": ["objectId", "null"]
          },
          "received_at": {
            "bsonType": ["date", "null"]
          },
          "replacement_requested_at": {
            "bsonType": ["date", "null"]
          },
          "problem": {
            "bsonType": ["object", "null"],
            "properties": {
              "kind": {
                "bsonType": "string",
                "enum": ["MISSING", "DEFECTIVE"]
              },
              "note": {
                "bsonType": ["string", "null"]
              },
              "photo": {
                "bsonType": ["string", "null"]
              },
              "provisioned_device_id": {
                "bsonType": ["objectId", "null"]
              },
              "at": {
                "bsonType": "date"
              }
            },
            "required": ["kind", "at"]
          },
          "commissioned_at": {
            "bsonType": ["date", "null"]
          },
          "_id": {
            "bsonType": ["objectId", "null"]
          }
        },
        "required": ["kind"]
      }
    },
    "submitted_at": {
      "bsonType": ["date", "null"]
    },
    "allocated_at": {
      "bsonType": ["date", "null"]
    },
    "commissioned_at": {
      "bsonType": ["date", "null"]
    },
    "cancelled_at": {
      "bsonType": ["date", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "updated_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["farm_id", "house_id", "created_by"]
})
db.getCollection("installationplans").createIndex({"house_id":1}, {"unique":true,"partialFilterExpression":{"status":{"$in":["DRAFT","SUBMITTED","ALLOCATED","INSTALLING"]}}})
db.getCollection("installationplans").createIndex({"devices.provisioned_device_id":1})
db.getCollection("installationplans").createIndex({"status":1,"submitted_at":1})

// ── invitations (model Invitation) ──
ensureCollection("invitations", {
  "bsonType": "object",
  "properties": {
    "farm_id": {
      "bsonType": "objectId"
    },
    "invited_email": {
      "bsonType": "string"
    },
    "invited_role": {
      "bsonType": "string",
      "enum": ["FARM_OWNER", "DOMAIN_EXPERT", "FARM_TECHNICIAN"]
    },
    "invited_by": {
      "bsonType": "objectId"
    },
    "house_ids": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "objectId"
      }
    },
    "token": {
      "bsonType": "string"
    },
    "status": {
      "bsonType": ["string", "null"],
      "enum": ["PENDING", "ACCEPTED", "DECLINED", "EXPIRED", null]
    },
    "expires_at": {
      "bsonType": "date"
    },
    "responded_at": {
      "bsonType": ["date", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["farm_id", "invited_email", "invited_role", "invited_by", "token", "expires_at"]
})
db.getCollection("invitations").createIndex({"token":1}, {"unique":true})
db.getCollection("invitations").createIndex({"farm_id":1,"invited_email":1,"status":1})

// ── maintenanceplans (model MaintenancePlan) ──
ensureCollection("maintenanceplans", {
  "bsonType": "object",
  "properties": {
    "farm_id": {
      "bsonType": "objectId"
    },
    "house_id": {
      "bsonType": "objectId"
    },
    "equipment": {
      "bsonType": "string",
      "enum": ["PUMP", "FAN", "SENSOR", "NOZZLE", "CALIBRATION"]
    },
    "basis": {
      "bsonType": "string",
      "enum": ["RUN_HOURS", "SWITCHES", "CALENDAR"]
    },
    "interval": {
      "bsonType": "number"
    },
    "checklist_template": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "string"
      }
    },
    "state": {
      "bsonType": ["string", "null"],
      "enum": ["SCHEDULED", "DUE", "OVERDUE", "RETIRED", null]
    },
    "next_due_at": {
      "bsonType": ["date", "null"]
    },
    "due_since": {
      "bsonType": ["date", "null"]
    },
    "overdue_notified_at": {
      "bsonType": ["date", "null"]
    },
    "last_reminder_at": {
      "bsonType": ["date", "null"]
    },
    "last_done_at": {
      "bsonType": ["date", "null"]
    },
    "source": {
      "bsonType": "string"
    },
    "note": {
      "bsonType": ["string", "null"]
    },
    "comments": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "by": {
            "bsonType": "objectId"
          },
          "text": {
            "bsonType": "string"
          },
          "at": {
            "bsonType": "date"
          }
        },
        "required": ["by", "text", "at"]
      }
    },
    "records": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "work_order_id": {
            "bsonType": "objectId"
          },
          "node_id": {
            "bsonType": ["objectId", "null"]
          },
          "kind": {
            "bsonType": "string",
            "enum": ["MAINTENANCE", "CALIBRATION"]
          },
          "by": {
            "bsonType": "objectId"
          },
          "at": {
            "bsonType": "date"
          },
          "next_due_at": {
            "bsonType": ["date", "null"]
          }
        },
        "required": ["work_order_id", "kind", "by", "at"]
      }
    },
    "created_by": {
      "bsonType": "objectId"
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["farm_id", "house_id", "equipment", "basis", "interval", "source", "created_by"]
})
db.getCollection("maintenanceplans").createIndex({"house_id":1,"equipment":1})
db.getCollection("maintenanceplans").createIndex({"state":1,"next_due_at":1})

// ── notifications (model Notification) ──
ensureCollection("notifications", {
  "bsonType": "object",
  "properties": {
    "user_id": {
      "bsonType": "objectId"
    },
    "title": {
      "bsonType": "string"
    },
    "body": {
      "bsonType": "string"
    },
    "ref": {
      "bsonType": ["object", "null"],
      "properties": {
        "kind": {
          "bsonType": "string",
          "enum": ["alert", "health_report", "health_day", "expert_decision", "parameter_review", "coefficient_proposal", "work_order", "device_action", "weather_rules", "config_profile", "recommendation_rule", "harvest_cycle", "invitation", "installation_plan"]
        },
        "id": {
          "bsonType": "objectId"
        }
      },
      "required": ["kind", "id"]
    },
    "farm_id": {
      "bsonType": ["objectId", "null"]
    },
    "house_id": {
      "bsonType": ["objectId", "null"]
    },
    "zone_id": {
      "bsonType": ["objectId", "null"]
    },
    "read_at": {
      "bsonType": ["date", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["user_id", "title", "body"]
})
db.getCollection("notifications").createIndex({"user_id":1,"created_at":-1})
db.getCollection("notifications").createIndex({"created_at":1}, {"expireAfterSeconds":7776000})

// ── parameterreviews (model ParameterReview) ──
ensureCollection("parameterreviews", {
  "bsonType": "object",
  "properties": {
    "target_id": {
      "bsonType": "objectId"
    },
    "zone_id": {
      "bsonType": ["objectId", "null"]
    },
    "house_id": {
      "bsonType": ["objectId", "null"]
    },
    "camera_node_id": {
      "bsonType": ["objectId", "null"]
    },
    "farm_id": {
      "bsonType": "objectId"
    },
    "group": {
      "bsonType": "string",
      "enum": ["thresholds", "fuzzy", "detection", "return_rate_drop", "health_levels", "counting_schedule", "counting_ring"]
    },
    "old_values": {},
    "new_values": {},
    "status": {
      "bsonType": ["string", "null"],
      "enum": ["PENDING_REVIEW", "ACCEPTED", "REVERTED", "ADJUSTED", "PROPOSED", "REJECTED", null]
    },
    "kind": {
      "bsonType": ["string", "null"],
      "enum": ["CHANGE", "PROPOSAL", null]
    },
    "source": {
      "bsonType": ["string", "null"],
      "enum": ["OWNER", "TECHNICIAN", "FALSE_ALERT_REVIEW", null]
    },
    "work_order_id": {
      "bsonType": ["objectId", "null"]
    },
    "alert_id": {
      "bsonType": ["objectId", "null"]
    },
    "evidence": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "alert_id": {
            "bsonType": "objectId"
          },
          "at": {
            "bsonType": "date"
          },
          "title": {
            "bsonType": "string"
          },
          "false_by": {
            "bsonType": ["string", "null"],
            "enum": ["REJECTED", "NOTHING_UNUSUAL", "FALSE_ALERT", null]
          },
          "reading": {}
        },
        "required": ["alert_id", "at", "title"]
      }
    },
    "note": {
      "bsonType": ["string", "null"]
    },
    "changed_by": {
      "bsonType": ["objectId", "null"]
    },
    "reviewed_by": {
      "bsonType": ["objectId", "null"]
    },
    "reviewed_at": {
      "bsonType": ["date", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "updated_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["target_id", "farm_id", "group", "old_values", "new_values"]
})
db.getCollection("parameterreviews").createIndex({"zone_id":1,"group":1,"status":1})
db.getCollection("parameterreviews").createIndex({"target_id":1,"group":1}, {"unique":true,"partialFilterExpression":{"status":"PENDING_REVIEW"}})
db.getCollection("parameterreviews").createIndex({"target_id":1,"group":1,"source":1}, {"unique":true,"partialFilterExpression":{"status":"PROPOSED"}})
db.getCollection("parameterreviews").createIndex({"farm_id":1,"created_at":-1})

// ── provisioneddevices (model ProvisionedDevice) ──
ensureCollection("provisioneddevices", {
  "bsonType": "object",
  "properties": {
    "device_id": {
      "bsonType": "string"
    },
    "kind": {
      "bsonType": "string",
      "enum": ["SENSOR", "CAMERA"]
    },
    "secret_key_hash": {
      "bsonType": "string"
    },
    "broker_secret_hash": {
      "bsonType": ["string", "null"]
    },
    "chip_mac": {
      "bsonType": ["string", "null"]
    },
    "setup_code_hash": {
      "bsonType": ["string", "null"]
    },
    "setup_code_expires_at": {
      "bsonType": ["date", "null"]
    },
    "claimed_at": {
      "bsonType": ["date", "null"]
    },
    "revoked_at": {
      "bsonType": ["date", "null"]
    },
    "revoke_reason": {
      "bsonType": ["string", "null"]
    },
    "simulated": {
      "bsonType": ["bool", "null"]
    },
    "created_by": {
      "bsonType": ["objectId", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["device_id", "kind", "secret_key_hash"]
})
db.getCollection("provisioneddevices").createIndex({"device_id":1}, {"unique":true})
db.getCollection("provisioneddevices").createIndex({"chip_mac":1}, {"unique":true,"sparse":true})
db.getCollection("provisioneddevices").createIndex({"setup_code_hash":1}, {"unique":true,"sparse":true})

// ── pushtokens (model PushToken) ──
ensureCollection("pushtokens", {
  "bsonType": "object",
  "properties": {
    "user_id": {
      "bsonType": "objectId"
    },
    "token": {
      "bsonType": "string"
    },
    "platform": {
      "bsonType": "string",
      "enum": ["android", "ios"]
    },
    "last_seen_at": {
      "bsonType": ["date", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["user_id", "token", "platform"]
})
db.getCollection("pushtokens").createIndex({"user_id":1})
db.getCollection("pushtokens").createIndex({"token":1}, {"unique":true})

// ── recommendationrules (model RecommendationRule) ──
ensureCollection("recommendationrules", {
  "bsonType": "object",
  "properties": {
    "farm_id": {
      "bsonType": "objectId"
    },
    "author_id": {
      "bsonType": "objectId"
    },
    "name": {
      "bsonType": "string"
    },
    "indicator": {
      "bsonType": "string",
      "enum": ["TIME_IN_RANGE", "AIR_HOURS_OVER", "RETURN_RATE", "NOISE_EPISODES", "MISTING_INEFFECTIVE"]
    },
    "comparison": {
      "bsonType": "string",
      "enum": ["GTE", "LTE"]
    },
    "value": {
      "bsonType": "number"
    },
    "window_days": {
      "bsonType": "number"
    },
    "action": {},
    "source": {
      "bsonType": "string"
    },
    "active": {
      "bsonType": ["bool", "null"]
    },
    "pending_approval": {
      "bsonType": ["bool", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "updated_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["farm_id", "author_id", "name", "indicator", "comparison", "value", "window_days", "action", "source"]
})
db.getCollection("recommendationrules").createIndex({"farm_id":1,"active":1})

// ── recommendations (model Recommendation) ──
ensureCollection("recommendations", {
  "bsonType": "object",
  "properties": {
    "farm_id": {
      "bsonType": "objectId"
    },
    "house_id": {
      "bsonType": "objectId"
    },
    "rule_id": {
      "bsonType": "objectId"
    },
    "rule_snapshot": {},
    "status": {
      "bsonType": ["string", "null"],
      "enum": ["OPEN", "ACCEPTED", "REJECTED", "EXPIRED", "MEASURED", null]
    },
    "evidence": {},
    "raised_at": {
      "bsonType": "date"
    },
    "raised_for": {
      "bsonType": "string"
    },
    "decided_by": {
      "bsonType": ["objectId", "null"]
    },
    "decided_at": {
      "bsonType": ["date", "null"]
    },
    "expired_at": {
      "bsonType": ["date", "null"]
    },
    "reject_reason": {
      "bsonType": ["string", "null"]
    },
    "work_order_id": {
      "bsonType": ["objectId", "null"]
    },
    "review_ids": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "objectId"
      }
    },
    "effect": {},
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["farm_id", "house_id", "rule_id", "evidence", "raised_at", "raised_for"]
})
db.getCollection("recommendations").createIndex({"rule_id":1,"house_id":1}, {"unique":true,"partialFilterExpression":{"status":"OPEN"}})
db.getCollection("recommendations").createIndex({"house_id":1,"status":1})
db.getCollection("recommendations").createIndex({"farm_id":1,"status":1,"raised_at":-1})
db.getCollection("recommendations").createIndex({"status":1,"raised_at":1})
db.getCollection("recommendations").createIndex({"status":1,"decided_at":1})

// ── relayevents (model RelayEvent) ──
ensureCollection("relayevents", {
  "bsonType": "object",
  "properties": {
    "node_id": {
      "bsonType": "objectId"
    },
    "zone_id": {
      "bsonType": "objectId"
    },
    "at": {
      "bsonType": "date"
    },
    "relay": {
      "bsonType": "string",
      "enum": ["misting", "ventilation", "speaker"]
    },
    "state": {
      "bsonType": "bool"
    },
    "mode": {
      "bsonType": "string",
      "enum": ["AUTO", "MANUAL"]
    },
    "cause": {
      "bsonType": "string",
      "enum": ["AUTO", "MANUAL", "OVERRIDE_END", "SAFE_STATE", "MISTING_LATCH"]
    },
    "temperature": {
      "bsonType": ["number", "null"]
    },
    "humidity": {
      "bsonType": ["number", "null"]
    },
    "demand_pct": {
      "bsonType": ["number", "null"]
    },
    "compensation_pct": {
      "bsonType": ["number", "null"]
    },
    "override_log_id": {
      "bsonType": ["objectId", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["node_id", "zone_id", "at", "relay", "state", "mode", "cause"]
})
db.getCollection("relayevents").createIndex({"node_id":1,"relay":1,"at":1}, {"unique":true})
db.getCollection("relayevents").createIndex({"zone_id":1,"at":1})
db.getCollection("relayevents").createIndex({"at":1}, {"expireAfterSeconds":7776000})

// ── relayoverridelogs (model RelayOverrideLog) ──
ensureCollection("relayoverridelogs", {
  "bsonType": "object",
  "properties": {
    "node_id": {
      "bsonType": "objectId"
    },
    "zone_id": {
      "bsonType": "objectId"
    },
    "farm_id": {
      "bsonType": "objectId"
    },
    "relay": {
      "bsonType": "string",
      "enum": ["misting", "ventilation", "speaker"]
    },
    "state": {
      "bsonType": "bool"
    },
    "started_by": {
      "bsonType": "objectId"
    },
    "started_by_role": {
      "bsonType": "string"
    },
    "started_at": {
      "bsonType": "date"
    },
    "expires_at": {
      "bsonType": "date"
    },
    "ended_at": {
      "bsonType": ["date", "null"]
    },
    "end_reason": {
      "bsonType": ["string", "null"],
      "enum": ["EXPIRED", "CLEARED_EARLY", "REPLACED", null]
    },
    "alert_confirmed": {
      "bsonType": ["bool", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["node_id", "zone_id", "farm_id", "relay", "state", "started_by", "started_by_role", "started_at", "expires_at"]
})
db.getCollection("relayoverridelogs").createIndex({"node_id":1,"started_at":-1})
db.getCollection("relayoverridelogs").createIndex({"zone_id":1,"started_at":-1})
db.getCollection("relayoverridelogs").createIndex({"ended_at":1,"expires_at":1})

// ── sensornodes (model SensorNode) ──
ensureCollection("sensornodes", {
  "bsonType": "object",
  "properties": {
    "device_id": {
      "bsonType": "string"
    },
    "zone_id": {
      "bsonType": "objectId"
    },
    "firmware_version": {
      "bsonType": ["string", "null"]
    },
    "ota_pending": {
      "bsonType": ["object", "null"],
      "properties": {
        "version": {
          "bsonType": "string"
        },
        "url": {
          "bsonType": "string"
        },
        "requested_at": {
          "bsonType": "date"
        },
        "requested_by": {
          "bsonType": ["objectId", "null"]
        },
        "sha256": {
          "bsonType": ["string", "null"]
        },
        "rollout_id": {
          "bsonType": ["objectId", "null"]
        },
        "progress": {
          "bsonType": ["object", "null"],
          "properties": {
            "stage": {
              "bsonType": "string",
              "enum": ["RECEIVED", "DOWNLOADING", "REBOOTING"]
            },
            "percent": {
              "bsonType": ["number", "null"]
            },
            "at": {
              "bsonType": "date"
            }
          },
          "required": ["stage", "at"]
        }
      },
      "required": ["version", "url", "requested_at"]
    },
    "ota_failed": {
      "bsonType": ["object", "null"],
      "properties": {
        "version": {
          "bsonType": "string"
        },
        "failed_at": {
          "bsonType": "date"
        },
        "running_version": {
          "bsonType": ["string", "null"]
        },
        "reason": {
          "bsonType": ["string", "null"]
        },
        "url": {
          "bsonType": ["string", "null"]
        },
        "sha256": {
          "bsonType": ["string", "null"]
        },
        "rollout_id": {
          "bsonType": ["objectId", "null"]
        }
      },
      "required": ["version", "failed_at"]
    },
    "last_heartbeat": {
      "bsonType": ["date", "null"]
    },
    "status": {
      "bsonType": ["string", "null"],
      "enum": ["PENDING", "ONLINE", "OFFLINE", null]
    },
    "applied_config_version": {
      "bsonType": ["number", "null"]
    },
    "config_sync": {
      "bsonType": ["string", "null"],
      "enum": ["PENDING", "APPLIED", "MISMATCH", "UNKNOWN", null]
    },
    "config_stale_heartbeats": {
      "bsonType": ["number", "null"]
    },
    "rssi": {
      "bsonType": ["number", "null"]
    },
    "booted_at": {
      "bsonType": ["date", "null"]
    },
    "free_heap": {
      "bsonType": ["number", "null"]
    },
    "reset_reason": {
      "bsonType": ["string", "null"]
    },
    "ip": {
      "bsonType": ["string", "null"]
    },
    "relay_states": {
      "bsonType": ["object", "null"],
      "properties": {
        "misting": {
          "bsonType": ["bool", "null"]
        },
        "speaker": {
          "bsonType": ["bool", "null"]
        },
        "ventilation": {
          "bsonType": ["bool", "null"]
        }
      }
    },
    "relays": {
      "bsonType": ["object", "null"],
      "properties": {
        "misting": {
          "bsonType": ["object", "null"],
          "properties": {
            "mode": {
              "bsonType": ["string", "null"],
              "enum": ["AUTO", "MANUAL", null]
            },
            "override_expiry": {
              "bsonType": ["date", "null"]
            },
            "override_by": {
              "bsonType": ["objectId", "null"]
            }
          }
        },
        "speaker": {
          "bsonType": ["object", "null"],
          "properties": {
            "mode": {
              "bsonType": ["string", "null"],
              "enum": ["AUTO", "MANUAL", null]
            },
            "override_expiry": {
              "bsonType": ["date", "null"]
            },
            "override_by": {
              "bsonType": ["objectId", "null"]
            }
          }
        },
        "ventilation": {
          "bsonType": ["object", "null"],
          "properties": {
            "mode": {
              "bsonType": ["string", "null"],
              "enum": ["AUTO", "MANUAL", null]
            },
            "override_expiry": {
              "bsonType": ["date", "null"]
            },
            "override_by": {
              "bsonType": ["objectId", "null"]
            }
          }
        }
      }
    },
    "control_mode": {
      "bsonType": ["string", "null"],
      "enum": ["AUTO", "MANUAL", null]
    },
    "override_expiry": {
      "bsonType": ["date", "null"]
    },
    "speaker_schedule": {
      "bsonType": ["object", "null"],
      "properties": {
        "enabled": {
          "bsonType": ["bool", "null"]
        },
        "windows": {
          "bsonType": ["array", "null"],
          "items": {
            "bsonType": "object",
            "properties": {
              "start": {
                "bsonType": ["string", "null"]
              },
              "end": {
                "bsonType": ["string", "null"]
              },
              "_id": {
                "bsonType": ["objectId", "null"]
              }
            }
          }
        }
      }
    },
    "audio": {
      "bsonType": ["object", "null"],
      "properties": {
        "current_track": {
          "bsonType": ["number", "null"]
        },
        "volume": {
          "bsonType": ["number", "null"]
        },
        "playing": {
          "bsonType": ["bool", "null"]
        },
        "loop": {
          "bsonType": ["bool", "null"]
        }
      }
    },
    "registered_at": {
      "bsonType": ["date", "null"]
    },
    "registered_by": {
      "bsonType": ["objectId", "null"]
    },
    "simulated": {
      "bsonType": ["bool", "null"]
    },
    "activation_overdue_at": {
      "bsonType": ["date", "null"]
    },
    "decommissioned_at": {
      "bsonType": ["date", "null"]
    },
    "decommission_reason": {
      "bsonType": ["string", "null"]
    },
    "replaced_by": {
      "bsonType": ["objectId", "null"]
    },
    "relay_usage": {
      "bsonType": ["object", "null"],
      "properties": {
        "misting": {
          "bsonType": ["object", "null"],
          "properties": {
            "on_hours": {
              "bsonType": ["number", "null"]
            },
            "switches": {
              "bsonType": ["number", "null"]
            },
            "since_service_hours": {
              "bsonType": ["number", "null"]
            },
            "since_service_switches": {
              "bsonType": ["number", "null"]
            }
          }
        },
        "ventilation": {
          "bsonType": ["object", "null"],
          "properties": {
            "on_hours": {
              "bsonType": ["number", "null"]
            },
            "switches": {
              "bsonType": ["number", "null"]
            },
            "since_service_hours": {
              "bsonType": ["number", "null"]
            },
            "since_service_switches": {
              "bsonType": ["number", "null"]
            }
          }
        },
        "counted_until": {
          "bsonType": ["date", "null"]
        },
        "last_misting_on": {
          "bsonType": ["bool", "null"]
        },
        "last_ventilation_on": {
          "bsonType": ["bool", "null"]
        }
      }
    },
    "actuator_baseline": {
      "bsonType": ["object", "null"],
      "properties": {
        "misting_a": {
          "bsonType": ["number", "null"]
        },
        "ventilation_a": {
          "bsonType": ["number", "null"]
        }
      }
    },
    "speaker_ready": {
      "bsonType": ["bool", "null"]
    },
    "wifi_ssid": {
      "bsonType": ["string", "null"]
    },
    "wifi_change": {
      "bsonType": ["object", "null"],
      "properties": {
        "ssid": {
          "bsonType": "string"
        },
        "status": {
          "bsonType": "string",
          "enum": ["PENDING", "APPLIED", "FAILED"]
        },
        "requested_at": {
          "bsonType": "date"
        },
        "requested_by": {
          "bsonType": ["objectId", "null"]
        },
        "finished_at": {
          "bsonType": ["date", "null"]
        }
      },
      "required": ["ssid", "status", "requested_at"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["device_id", "zone_id"]
})
db.getCollection("sensornodes").createIndex({"device_id":1}, {"unique":true})
db.getCollection("sensornodes").createIndex({"status":1,"last_heartbeat":1})
db.getCollection("sensornodes").createIndex({"zone_id":1})
db.getCollection("sensornodes").createIndex({"status":1,"registered_at":1})

// ── systemsettings (model SystemSetting) ──
ensureCollection("systemsettings", {
  "bsonType": "object",
  "properties": {
    "_singleton": {
      "bsonType": ["bool", "null"]
    },
    "default_thresholds": {
      "bsonType": ["object", "null"],
      "properties": {
        "temp_min": {
          "bsonType": "number"
        },
        "temp_max": {
          "bsonType": "number"
        },
        "humidity_min": {
          "bsonType": "number"
        },
        "humidity_max": {
          "bsonType": "number"
        },
        "light_max": {
          "bsonType": "number"
        },
        "nh3_max": {
          "bsonType": "number"
        },
        "co2_max": {
          "bsonType": "number"
        }
      },
      "required": ["temp_min", "temp_max", "humidity_min", "humidity_max", "light_max", "nh3_max", "co2_max"]
    },
    "default_thresholds_source": {
      "bsonType": ["string", "null"]
    },
    "default_thresholds_updated_at": {
      "bsonType": ["date", "null"]
    },
    "updated_by": {
      "bsonType": ["objectId", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "updated_at": {
      "bsonType": ["date", "null"]
    }
  }
})
db.getCollection("systemsettings").createIndex({"_singleton":1}, {"unique":true})

// ── telemetries (model Telemetry) ──
ensureCollection("telemetries", {
  "bsonType": "object",
  "properties": {
    "node_id": {
      "bsonType": "objectId"
    },
    "zone_id": {
      "bsonType": "objectId"
    },
    "timestamp": {
      "bsonType": "date"
    },
    "temperature": {
      "bsonType": ["number", "null"]
    },
    "humidity": {
      "bsonType": ["number", "null"]
    },
    "light_lux": {
      "bsonType": ["number", "null"]
    },
    "nh3_ppm": {
      "bsonType": ["number", "null"]
    },
    "co2_ppm": {
      "bsonType": ["number", "null"]
    },
    "sound_db": {
      "bsonType": ["number", "null"]
    },
    "misting_pct": {
      "bsonType": ["number", "null"]
    },
    "ventilation_pct": {
      "bsonType": ["number", "null"]
    },
    "misting_on": {
      "bsonType": ["bool", "null"]
    },
    "ventilation_on": {
      "bsonType": ["bool", "null"]
    },
    "pump_current_a": {
      "bsonType": ["number", "null"]
    },
    "fan_current_a": {
      "bsonType": ["number", "null"]
    },
    "is_anomaly": {
      "bsonType": ["bool", "null"]
    },
    "stale_fields": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "string"
      }
    },
    "anomaly_fields": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "string"
      }
    },
    "buffered": {
      "bsonType": ["bool", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["node_id", "zone_id", "timestamp"]
})
db.getCollection("telemetries").createIndex({"zone_id":1,"timestamp":-1})
db.getCollection("telemetries").createIndex({"node_id":1,"timestamp":1}, {"unique":true})
db.getCollection("telemetries").createIndex({"timestamp":1}, {"expireAfterSeconds":7776000})

// ── users (model User) ──
ensureCollection("users", {
  "bsonType": "object",
  "properties": {
    "email": {
      "bsonType": "string"
    },
    "phone": {
      "bsonType": ["string", "null"]
    },
    "password_hash": {
      "bsonType": "string"
    },
    "full_name": {
      "bsonType": "string"
    },
    "role": {
      "bsonType": ["string", "null"],
      "enum": ["ADMIN", "FARM_OWNER", "DOMAIN_EXPERT", "FARM_TECHNICIAN", null]
    },
    "avatar_url": {
      "bsonType": ["string", "null"]
    },
    "status": {
      "bsonType": ["string", "null"],
      "enum": ["ACTIVE", "LOCKED", "DELETION_REQUESTED", "DELETED", null]
    },
    "must_change_password": {
      "bsonType": ["bool", "null"]
    },
    "locked_at": {
      "bsonType": ["date", "null"]
    },
    "locked_reason": {
      "bsonType": ["string", "null"]
    },
    "notification_preferences": {
      "bsonType": ["object", "null"],
      "properties": {
        "push": {
          "bsonType": ["bool", "null"]
        },
        "telegram": {
          "bsonType": ["bool", "null"]
        },
        "by_severity": {
          "bsonType": ["object", "null"],
          "properties": {
            "CRITICAL": {
              "bsonType": ["object", "null"],
              "properties": {
                "push": {
                  "bsonType": ["bool", "null"]
                },
                "telegram": {
                  "bsonType": ["bool", "null"]
                }
              }
            },
            "HIGH": {
              "bsonType": ["object", "null"],
              "properties": {
                "push": {
                  "bsonType": ["bool", "null"]
                },
                "telegram": {
                  "bsonType": ["bool", "null"]
                }
              }
            },
            "MEDIUM": {
              "bsonType": ["object", "null"],
              "properties": {
                "push": {
                  "bsonType": ["bool", "null"]
                },
                "telegram": {
                  "bsonType": ["bool", "null"]
                }
              }
            },
            "LOW": {
              "bsonType": ["object", "null"],
              "properties": {
                "push": {
                  "bsonType": ["bool", "null"]
                },
                "telegram": {
                  "bsonType": ["bool", "null"]
                }
              }
            }
          }
        },
        "quiet_hours": {
          "bsonType": ["object", "null"],
          "properties": {
            "start": {
              "bsonType": ["string", "null"]
            },
            "end": {
              "bsonType": ["string", "null"]
            }
          }
        }
      }
    },
    "telegram_chat_id": {
      "bsonType": ["string", "null"]
    },
    "telegram_link_code_hash": {
      "bsonType": ["string", "null"]
    },
    "telegram_link_expires_at": {
      "bsonType": ["date", "null"]
    },
    "password_reset_token_hash": {
      "bsonType": ["string", "null"]
    },
    "password_reset_expires_at": {
      "bsonType": ["date", "null"]
    },
    "deletion_requested_at": {
      "bsonType": ["date", "null"]
    },
    "deletion_reminder_sent_at": {
      "bsonType": ["date", "null"]
    },
    "deleted_at": {
      "bsonType": ["date", "null"]
    },
    "refresh_tokens": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "token_hash": {
            "bsonType": ["string", "null"]
          },
          "expires": {
            "bsonType": ["date", "null"]
          },
          "_id": {
            "bsonType": ["objectId", "null"]
          }
        }
      }
    },
    "pinned_house_ids": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "objectId"
      }
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "updated_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["email", "password_hash", "full_name"]
})
db.getCollection("users").createIndex({"email":1}, {"unique":true})
db.getCollection("users").createIndex({"telegram_link_code_hash":1}, {"sparse":true})
db.getCollection("users").createIndex({"status":1})

// ── weathercompensations (model WeatherCompensation) ──
ensureCollection("weathercompensations", {
  "bsonType": "object",
  "properties": {
    "farm_id": {
      "bsonType": "objectId"
    },
    "house_id": {
      "bsonType": "objectId"
    },
    "rule_id": {
      "bsonType": "objectId"
    },
    "offset_pct": {
      "bsonType": "number"
    },
    "sent_at": {
      "bsonType": "date"
    },
    "expires_at": {
      "bsonType": "date"
    },
    "forecast": {
      "bsonType": ["object", "null"],
      "properties": {
        "temperature_max": {
          "bsonType": ["number", "null"]
        },
        "humidity_max": {
          "bsonType": ["number", "null"]
        },
        "rain_mm": {
          "bsonType": ["number", "null"]
        }
      }
    },
    "controllers": {
      "bsonType": "number"
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["farm_id", "house_id", "rule_id", "offset_pct", "sent_at", "expires_at", "controllers"]
})
db.getCollection("weathercompensations").createIndex({"house_id":1,"sent_at":-1})

// ── weatherobservations (model WeatherObservation) ──
ensureCollection("weatherobservations", {
  "bsonType": "object",
  "properties": {
    "farm_id": {
      "bsonType": "objectId"
    },
    "hour": {
      "bsonType": "date"
    },
    "temperature": {
      "bsonType": ["number", "null"]
    },
    "humidity": {
      "bsonType": ["number", "null"]
    },
    "precipitation_mm": {
      "bsonType": ["number", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["farm_id", "hour"]
})
db.getCollection("weatherobservations").createIndex({"farm_id":1,"hour":1}, {"unique":true})
db.getCollection("weatherobservations").createIndex({"hour":1}, {"expireAfterSeconds":7776000})

// ── workorders (model WorkOrder) ──
ensureCollection("workorders", {
  "bsonType": "object",
  "properties": {
    "farm_id": {
      "bsonType": "objectId"
    },
    "house_id": {
      "bsonType": "objectId"
    },
    "zone_id": {
      "bsonType": ["objectId", "null"]
    },
    "node_id": {
      "bsonType": ["objectId", "null"]
    },
    "alert_id": {
      "bsonType": ["objectId", "null"]
    },
    "alert_type": {
      "bsonType": ["string", "null"]
    },
    "kind": {
      "bsonType": ["string", "null"],
      "enum": ["REPAIR", "PREVENTIVE", "INSTALLATION", null]
    },
    "plan_id": {
      "bsonType": ["objectId", "null"]
    },
    "installation_plan_id": {
      "bsonType": ["objectId", "null"]
    },
    "installation_line_id": {
      "bsonType": ["objectId", "null"]
    },
    "commission_check": {
      "bsonType": ["object", "null"],
      "properties": {
        "checked_at": {
          "bsonType": "date"
        },
        "missing": {
          "bsonType": ["array", "null"],
          "items": {
            "bsonType": "string"
          }
        }
      },
      "required": ["checked_at"]
    },
    "recommendation_id": {
      "bsonType": ["objectId", "null"]
    },
    "checklist": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "item": {
            "bsonType": "string"
          },
          "result": {
            "bsonType": ["string", "null"],
            "enum": ["OK", "DEFECT", null]
          },
          "note": {
            "bsonType": ["string", "null"]
          },
          "photo": {
            "bsonType": ["string", "null"]
          },
          "by": {
            "bsonType": ["objectId", "null"]
          },
          "at": {
            "bsonType": ["date", "null"]
          },
          "repair_work_order_id": {
            "bsonType": ["objectId", "null"]
          }
        },
        "required": ["item"]
      }
    },
    "origin": {
      "bsonType": "string",
      "enum": ["ALERT", "OUTAGE", "EXPERT", "ONSITE_CHECK", "MANUAL", "PLAN", "CHECKLIST", "RECOMMENDATION", "INSTALLATION"]
    },
    "title": {
      "bsonType": "string"
    },
    "description": {
      "bsonType": ["string", "null"]
    },
    "status": {
      "bsonType": ["string", "null"],
      "enum": ["OPEN", "IN_PROGRESS", "WAITING_PARTS", "VERIFYING", "AWAITING_APPROVAL", "CLOSED", "CANCELLED", null]
    },
    "is_open": {
      "bsonType": ["bool", "null"]
    },
    "assignee_id": {
      "bsonType": ["objectId", "null"]
    },
    "opened_by": {
      "bsonType": ["objectId", "null"]
    },
    "cause": {
      "bsonType": ["string", "null"],
      "enum": ["WATER", "NOZZLE", "PUMP", "FAN", "DOOR", "SENSOR", "SPEAKER", "OTHER", null]
    },
    "work_note": {
      "bsonType": ["string", "null"]
    },
    "photos": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "string"
      }
    },
    "result": {
      "bsonType": ["string", "null"],
      "enum": ["REPAIRED", "SELF_RECOVERED", "DONE", "FALSE_ALERT", null]
    },
    "outcome": {
      "bsonType": ["string", "null"],
      "enum": ["FIXED", "FALSE_ALERT", "DEVICE_DAMAGED", "NOT_RESOLVED", null]
    },
    "false_alert": {
      "bsonType": ["object", "null"],
      "properties": {
        "measured_value": {
          "bsonType": "number"
        },
        "proposed": {},
        "review_id": {
          "bsonType": ["objectId", "null"]
        }
      },
      "required": ["measured_value", "proposed"]
    },
    "damage": {
      "bsonType": ["object", "null"],
      "properties": {
        "part": {
          "bsonType": "string"
        },
        "replaced_on_site": {
          "bsonType": "bool"
        }
      },
      "required": ["part", "replaced_on_site"]
    },
    "replacement": {
      "bsonType": ["object", "null"],
      "properties": {
        "kind": {
          "bsonType": "string",
          "enum": ["SENSOR", "CAMERA"]
        },
        "provisioned_device_id": {
          "bsonType": ["objectId", "null"]
        },
        "requested_at": {
          "bsonType": "date"
        },
        "allocated_at": {
          "bsonType": ["date", "null"]
        },
        "allocated_by": {
          "bsonType": ["objectId", "null"]
        },
        "received_at": {
          "bsonType": ["date", "null"]
        }
      },
      "required": ["kind", "requested_at"]
    },
    "tried_note": {
      "bsonType": ["string", "null"]
    },
    "cancel_reason": {
      "bsonType": ["string", "null"]
    },
    "opened_at": {
      "bsonType": ["date", "null"]
    },
    "started_at": {
      "bsonType": ["date", "null"]
    },
    "done_at": {
      "bsonType": ["date", "null"]
    },
    "verified_at": {
      "bsonType": ["date", "null"]
    },
    "closed_at": {
      "bsonType": ["date", "null"]
    },
    "assigned_at": {
      "bsonType": ["date", "null"]
    },
    "escalated_at": {
      "bsonType": ["date", "null"]
    },
    "device_left": {
      "bsonType": ["object", "null"],
      "properties": {
        "kind": {
          "bsonType": "string",
          "enum": ["REMOVED", "REPLACED", "MOVED"]
        },
        "at": {
          "bsonType": "date"
        }
      },
      "required": ["kind", "at"]
    },
    "history": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "from": {
            "bsonType": ["string", "null"],
            "enum": ["OPEN", "IN_PROGRESS", "WAITING_PARTS", "VERIFYING", "AWAITING_APPROVAL", "CLOSED", "CANCELLED", null]
          },
          "to": {
            "bsonType": "string",
            "enum": ["OPEN", "IN_PROGRESS", "WAITING_PARTS", "VERIFYING", "AWAITING_APPROVAL", "CLOSED", "CANCELLED"]
          },
          "by": {
            "bsonType": ["objectId", "null"]
          },
          "note": {
            "bsonType": ["string", "null"]
          },
          "at": {
            "bsonType": "date"
          }
        },
        "required": ["to", "at"]
      }
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    }
  },
  "required": ["farm_id", "house_id", "origin", "title"]
})
db.getCollection("workorders").createIndex({"house_id":1,"status":1})
db.getCollection("workorders").createIndex({"assignee_id":1,"status":1})
db.getCollection("workorders").createIndex({"status":1,"replacement.requested_at":1}, {"partialFilterExpression":{"status":"WAITING_PARTS"}})
db.getCollection("workorders").createIndex({"replacement.provisioned_device_id":1}, {"unique":true,"partialFilterExpression":{"is_open":true,"replacement.provisioned_device_id":{"$exists":true}}})
db.getCollection("workorders").createIndex({"plan_id":1,"status":1}, {"partialFilterExpression":{"plan_id":{"$exists":true}}})
db.getCollection("workorders").createIndex({"alert_id":1}, {"unique":true,"partialFilterExpression":{"is_open":true,"alert_id":{"$exists":true}}})

// ── zones (model Zone) ──
ensureCollection("zones", {
  "bsonType": "object",
  "properties": {
    "house_id": {
      "bsonType": "objectId"
    },
    "farm_id": {
      "bsonType": "objectId"
    },
    "name": {
      "bsonType": "string"
    },
    "floor": {
      "bsonType": ["number", "null"]
    },
    "is_deleted": {
      "bsonType": ["bool", "null"]
    },
    "deleted_at": {
      "bsonType": ["date", "null"]
    },
    "deleted_by": {
      "bsonType": ["objectId", "null"]
    },
    "thresholds": {
      "bsonType": ["object", "null"],
      "properties": {
        "temp_min": {
          "bsonType": ["number", "null"]
        },
        "temp_max": {
          "bsonType": ["number", "null"]
        },
        "humidity_min": {
          "bsonType": ["number", "null"]
        },
        "humidity_max": {
          "bsonType": ["number", "null"]
        },
        "light_max": {
          "bsonType": ["number", "null"]
        },
        "nh3_max": {
          "bsonType": ["number", "null"]
        },
        "co2_max": {
          "bsonType": ["number", "null"]
        }
      }
    },
    "threshold_history": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "changed_by": {
            "bsonType": ["objectId", "null"]
          },
          "changed_at": {
            "bsonType": ["date", "null"]
          },
          "old_values": {},
          "new_values": {},
          "source": {
            "bsonType": ["string", "null"],
            "enum": ["MANUAL", "RESET_TO_DEFAULT", "EXPERT_REVERT", "PROFILE", "PROPOSAL", null]
          },
          "changed_by_role": {
            "bsonType": ["string", "null"]
          },
          "_id": {
            "bsonType": ["objectId", "null"]
          }
        }
      }
    },
    "fuzzy_tuning": {
      "bsonType": ["object", "null"],
      "properties": {
        "fuzzy_humidity_band": {
          "bsonType": ["number", "null"]
        },
        "fuzzy_temp_band": {
          "bsonType": ["number", "null"]
        },
        "fuzzy_fan_dry_level": {
          "bsonType": ["number", "null"]
        },
        "fuzzy_window_sec": {
          "bsonType": ["number", "null"]
        },
        "fuzzy_input_filter": {
          "bsonType": ["bool", "null"]
        }
      }
    },
    "fuzzy_tuning_history": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "changed_by": {
            "bsonType": ["objectId", "null"]
          },
          "changed_by_role": {
            "bsonType": ["string", "null"]
          },
          "changed_at": {
            "bsonType": ["date", "null"]
          },
          "old_values": {},
          "new_values": {},
          "source": {
            "bsonType": ["string", "null"],
            "enum": ["MANUAL", "EXPERT_REVERT", "SUGGESTION_APPROVED", "PROFILE", null]
          },
          "_id": {
            "bsonType": ["objectId", "null"]
          }
        }
      }
    },
    "detection_tuning": {
      "bsonType": ["object", "null"],
      "properties": {
        "noise_margin_db": {
          "bsonType": ["number", "null"]
        },
        "noise_min_sec": {
          "bsonType": ["number", "null"]
        },
        "pump_dry_on_sec": {
          "bsonType": ["number", "null"]
        },
        "pump_dry_min_rise_pct": {
          "bsonType": ["number", "null"]
        },
        "speaker_drop_pct": {
          "bsonType": ["number", "null"]
        }
      }
    },
    "detection_tuning_history": {
      "bsonType": ["array", "null"],
      "items": {
        "bsonType": "object",
        "properties": {
          "changed_by": {
            "bsonType": ["objectId", "null"]
          },
          "changed_by_role": {
            "bsonType": ["string", "null"]
          },
          "changed_at": {
            "bsonType": ["date", "null"]
          },
          "old_values": {},
          "new_values": {},
          "source": {
            "bsonType": ["string", "null"],
            "enum": ["PROFILE", null]
          },
          "_id": {
            "bsonType": ["objectId", "null"]
          }
        }
      }
    },
    "config_version": {
      "bsonType": ["number", "null"]
    },
    "_id": {
      "bsonType": ["objectId", "null"]
    },
    "created_at": {
      "bsonType": ["date", "null"]
    },
    "updated_at": {
      "bsonType": ["date", "null"]
    }
  },
  "required": ["house_id", "farm_id", "name"]
})
db.getCollection("zones").createIndex({"house_id":1})
db.getCollection("zones").createIndex({"farm_id":1})
