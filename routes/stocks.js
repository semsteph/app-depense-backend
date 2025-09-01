const express = require("express");
const router = express.Router();

module.exports = (db) => {
  // ➕ Ajouter une entrée de stock
  router.post("/", async (req, res) => {
    try {
      const { produitId, quantite, date, entrepriseId } = req.body;

      if (!produitId  || !date || !entrepriseId) {
        return res.status(400).json({ error: "Tous les champs sont requis !" });
      }

      const [result] = await db.query(
        `INSERT INTO stocks (produit_id, quantite, date_maj, entrepriseId)
         VALUES (?, ?, ?, ?)`,
        [produitId, quantite, date, entrepriseId]
      );

      res.status(201).json({
        message: "✅ Stock ajouté avec succès",
        stock: {
          id: result.insertId,
          produitId,
          quantite,
          date,
          entrepriseId,
        },
      });
    } catch (err) {
      console.error("❌ Erreur lors de l’ajout du stock :", err);
      res.status(500).json({ error: "Erreur interne du serveur" });
    }
  });

  // ✅ Récupérer tous les stocks d'une entreprise avec stock restant
router.get("/:entrepriseId", async (req, res) => {
  try {
    const { entrepriseId } = req.params;
    const [rows] = await db.query(
      `SELECT s.id, s.produit_id, p.nom AS produitNom, 
              s.quantite, s.stock_restant, s.date_maj 
       FROM stocks s 
       JOIN produits p ON s.produit_id = p.id 
       WHERE s.entrepriseId = ? 
       ORDER BY s.date_maj DESC`,
      [entrepriseId]
    );
    res.json(rows);
  } catch (err) {
    console.error("❌ Erreur récupération stocks :", err);
    res.status(500).json({ error: "Erreur serveur" });
  }
});


  return router;
};
