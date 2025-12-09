const express = require("express");
require("dotenv").config();
const sequelize = require("./db");
const { getItem, createItem, updateItem } = require("./controllers/itemController");

const app = express();
app.use(express.json());

app.get("/items/:id", getItem);
app.post("/items", createItem);
app.put("/items/:id", updateItem);

// connect DB and start server
sequelize
  .authenticate()
  .then(() => {
    console.log("DB connected");
    app.listen(3000, () => console.log("API running on 3000"));
  })
  .catch((err) => console.error("DB error:", err));
