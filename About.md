Project: 
Lambda (Node.js, no VPC) → Upstash Redis → RDS MySQL (Public Access)
Because:
Upstash Redis works via HTTP (no VPC required, ideal for serverless)
Lambda without VPC gives lower cold start times
RDS MySQL is Public for simplicity (first-time project), accessed securely via → user + password + SSL (optional)

project-redis-cache/
├── src/
│   ├── db.js
│   ├── redisClient.js
│   ├── models/
│   │   └── Item.js
│   ├── controllers/
│   │   └── itemController.js
│   └── index.js
├── package.json
├── .env
└── README.md


STEP 1️⃣ — Install packages
mkdir project-redis-cache
cd project-redis-cache
npm init -y
npm install express sequelize mysql2 ioredis dotenv

STEP 2️⃣ — Setup .env
DB_HOST=127.0.0.1
DB_USER=root
DB_PASS=password
DB_NAME=myapp
DB_PORT=3306

REDIS_URL=your_upstash_redis_url
CACHE_TTL=300

👉 Upstash gives you URL like:

rediss://:password@eu1-cluster.redis.upstash.io:12345

STEP 3️⃣ — Create MySQL database locally

Run in MySQL console:

CREATE DATABASE myapp;
USE myapp;

CREATE TABLE items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255),
  description TEXT,
  price DECIMAL(10,2),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

STEP 4️⃣ — DB connection (src/db.js)
const { Sequelize } = require("sequelize");
require("dotenv").config();

const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASS,
  {
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    dialect: "mysql",
    logging: false,
  }
);

module.exports = sequelize;

STEP 5️⃣ — Redis client (src/redisClient.js)
const Redis = require("ioredis");
require("dotenv").config();

const redis = new Redis(process.env.REDIS_URL);

module.exports = redis;

STEP 6️⃣ — Sequelize model (src/models/Item.js)
const { DataTypes } = require("sequelize");

module.exports = (sequelize) => {
  return sequelize.define(
    "Item",
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      name: DataTypes.STRING,
      description: DataTypes.TEXT,
      price: DataTypes.DECIMAL(10, 2),
    },
    {
      tableName: "items",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );
};

STEP 7️⃣ — Controller logic (src/controllers/itemController.js)

👉 Cache-aside strategy:

GET:
    * check Redis
    * if HIT → return
    * if MISS → fetch DB → store in Redis
POST/PUT:
    * update DB
    * delete cache key

const redis = require("../redisClient");
const sequelize = require("../db");
const setupItem = require("../models/Item");

const Item = setupItem(sequelize);

const TTL = process.env.CACHE_TTL || 300;

exports.getItem = async (req, res) => {
  try {
    const id = req.params.id;
    const cacheKey = `item:${id}`;

    // check Redis
    const cached = await redis.get(cacheKey);
    if (cached) {
      console.log("CACHE HIT");
      return res.json(JSON.parse(cached));
    }

    // DB
    const item = await Item.findByPk(id);
    if (!item) return res.status(404).json({ message: "Not found" });

    // store to Redis
    await redis.set(cacheKey, JSON.stringify(item), "EX", TTL);

    console.log("CACHE MISS");
    return res.json(item);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "server error" });
  }
};

exports.createItem = async (req, res) => {
  try {
    const item = await Item.create(req.body);
    return res.status(201).json(item);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "server error" });
  }
};

exports.updateItem = async (req, res) => {
  try {
    const id = req.params.id;
    const item = await Item.findByPk(id);
    if (!item) return res.status(404).json({ message: "Not found" });

    await item.update(req.body);

    // clear cache
    const cacheKey = `item:${id}`;
    await redis.del(cacheKey);

    return res.json(item);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "server error" });
  }
};


STEP 8️⃣ — Express app (src/index.js)