const express = require("express");
const router = express.Router();
const db = require("../db");

// Ajouter une vente (sans stock, seulement produit)
router.post("/", async (req, res) => {
  try {
    const {
      produit_id,
      quantite,
      date_vente,
      type_paiement,
      entrepriseId,
    } = req.body;

    console.log("📩 Données reçues par l'API /ventes :", req.body);

    // 1) Validation
    if (!produit_id || !quantite || !date_vente || !type_paiement || !entrepriseId) {
      return res.status(400).json({ message: "⚠️ Champs manquants" });
    }

    const qte = Number(quantite);
    if (!Number.isFinite(qte) || qte <= 0) {
      return res.status(400).json({ message: "⚠️ Quantité invalide" });
    }

    // 2) Récupérer prix unitaire du produit
    const [produitRows] = await db.execute(
      "SELECT prix_unitaire FROM produits WHERE id = ? LIMIT 1",
      [produit_id]
    );

    if (produitRows.length === 0) {
      return res.status(404).json({ message: "❌ Produit introuvable" });
    }

    const prix = produitRows[0].prix_unitaire;

    // 3) Insérer la vente
    const [result] = await db.execute(
      `INSERT INTO ventes
       (produit_id, prix_unitaire, quantite, date_vente, type_paiement, entrepriseId)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [produit_id, prix, qte, date_vente, type_paiement, entrepriseId]
    );

    return res.status(201).json({
      message: "✅ Vente ajoutée avec succès",
      sale: {
        id: result.insertId,
        produit_id,
        prix_unitaire: prix,
        quantite: qte,
        date_vente,
        type_paiement,
        entrepriseId,
      },
    });
  } catch (err) {
    console.error("❌ Erreur API vente :", err);
    return res.status(500).json({ message: "Erreur serveur" });
  }
});




// Récupérer toutes les ventes d’une entreprise
router.get("/:entrepriseId", async (req, res) => {
  try {
    const { entrepriseId } = req.params;

    const [rows] = await db.execute(
      `SELECT v.id, v.produit_id, p.nom AS produit, v.prix_unitaire, v.quantite, 
              (v.prix_unitaire * v.quantite) AS montant, 
              v.date_vente, v.type_paiement, v.entrepriseId
       FROM ventes v
       JOIN produits p ON v.produit_id = p.id
       WHERE v.entrepriseId = ?
       ORDER BY v.date_vente DESC`,
      [entrepriseId]
    );

    res.status(200).json(rows);
  } catch (err) {
    console.error("❌ Erreur récupération ventes :", err);
    res.status(500).json({ message: "Erreur serveur" });
  }
});


module.exports = router;
