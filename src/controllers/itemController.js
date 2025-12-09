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
