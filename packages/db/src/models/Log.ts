import type { InferSchemaType } from 'mongoose'
import { LogLevelValues } from '@putong-oj/shared'
import mongoose from '../client.js'

const logSchema = new mongoose.Schema({
  at: {
    type: Date,
    required: true,
  },
  level: {
    type: String,
    required: true,
    enum: LogLevelValues,
  },
  actor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  message: {
    type: String,
    required: true,
  },
  clientIp: {
    type: String,
  },
  sessionId: {
    type: String,
  },
  requestId: {
    type: String,
  },
}, {
  collection: 'Log',
  versionKey: false,
})

logSchema.index({ at: -1 })
logSchema.index({ actor: 1, at: -1 })
logSchema.index({ level: 1, at: -1 })

const Log = mongoose.model('Log', logSchema)

export type LogEvent = InferSchemaType<typeof logSchema>
export default Log
