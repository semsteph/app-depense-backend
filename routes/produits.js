// backend/routes/produits.js
const express = require("express");
const router = express.Router();

module.exports = (db) => {
  /**
   * ➕ Ajouter un produit
   * URL : POST /api/produits
   * Body : { nom, prix_unitaire, entrepriseId }
   */
  router.post("/", async (req, res) => {
    try {
      const { nom, prix_unitaire, entrepriseId } = req.body;

      // Vérification des champs obligatoires
      if (!nom || !prix_unitaire || !entrepriseId) {
        return res.status(400).json({
          error: "Nom, prix et entrepriseId sont requis !",
        });
      }

      // Insertion du produit dans la table
      const [result] = await db.query(
        "INSERT INTO produits (nom, prix_unitaire, entrepriseId) VALUES (?, ?, ?)",
        [nom, prix_unitaire, entrepriseId]
      );

      res.status(201).json({
        message: "✅ Produit ajouté avec succès",
        produit: {
          id: result.insertId,
          nom,
          prix_unitaire,
          entrepriseId,
        },
      });
    } catch (err) {
      console.error("❌ Erreur lors de l’ajout :", err);
      res.status(500).json({ error: "Erreur interne du serveur" });
    }
  });

  /**
   * 🔹 Récupérer tous les produits d'une entreprise
   * URL : GET /api/produits?entrepriseId=1
   */
  router.get("/", async (req, res) => {
    try {
      const { entrepriseId } = req.query;

      if (!entrepriseId) {
        return res
          .status(400)
          .json({ error: "⚠️ Paramètre entrepriseId manquant" });
      }

      const [produits] = await db.query(
        "SELECT id, nom, prix_unitaire FROM produits WHERE entrepriseId = ? ORDER BY id DESC",
        [entrepriseId]
      );

      res.json(produits);
    } catch (err) {
      console.error("❌ Erreur récupération produits :", err);
      res.status(500).json({ error: "Erreur serveur" });
    }
  });

  return router;
};
