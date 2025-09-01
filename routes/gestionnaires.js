// routes/gestionnaires.js
const express = require("express");
const router = express.Router();
const crypto = require("crypto");

// La fonction prend le pool MySQL
module.exports = (db) => {

  // --- GET tous les gestionnaires ---
 router.get("/", async (req, res) => {
  try {
    const { entreprise_id } = req.query;

    if (!entreprise_id) {
      return res.status(400).json({ message: "⚠️ entreprise_id manquant" });
    }

    const [rows] = await db.query(
      "SELECT id, nom, prenom, email, telephone FROM gestionnaires WHERE entreprise_id = ? ORDER BY id DESC",
      [entreprise_id]
    );

    res.json(rows);
  } catch (err) {
    console.error("❌ Erreur GET /gestionnaires :", err);
    res.status(500).json({ message: "Erreur serveur" });
  }
});


  // --- POST ajouter un gestionnaire ---
  router.post("/", async (req, res) => {
  try {
    const { nom, prenom, email, telephone, entreprise_id } = req.body;

    if (!nom || !prenom || !email || !telephone || !entreprise_id) {
      return res.status(400).json({
        ok: false,
        message: "⚠️ Veuillez remplir tous les champs, y compris l'entreprise."
      });
    }

    // Vérifier que l'entreprise existe
    const [entreprise] = await db.query(
      "SELECT id FROM entreprise WHERE id = ? LIMIT 1",
      [entreprise_id]
    );
    if (entreprise.length === 0) {
      return res.status(404).json({
        ok: false,
        message: "⚠️ Entreprise introuvable."
      });
    }

    // Générer un mot de passe aléatoire
    const password = crypto.randomBytes(5).toString("hex"); // ~10 caractères

    // Insérer le gestionnaire avec l'entreprise
    const [result] = await db.query(
      "INSERT INTO gestionnaires (nom, prenom, email, telephone, password, entreprise_id) VALUES (?, ?, ?, ?, ?, ?)",
      [nom, prenom, email, telephone, password, entreprise_id]
    );

    res.json({
      ok: true,
      password,
      message: "✅ Gestionnaire ajouté avec succès"
    });
  } catch (err) {
    console.error("❌ Erreur POST /gestionnaires :", err);
    res.status(500).json({ ok: false, message: "Erreur serveur" });
  }
});


  // --- PUT modifier un gestionnaire ---
  router.put("/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { nom, prenom, email, telephone } = req.body;

      if (!nom || !prenom || !email || !telephone) {
        return res.status(400).json({ ok: false, message: "⚠️ Veuillez remplir tous les champs." });
      }

      const [result] = await db.query(
        "UPDATE gestionnaires SET nom = ?, prenom = ?, email = ?, telephone = ? WHERE id = ?",
        [nom, prenom, email, telephone, id]
      );

      if (result.affectedRows === 0) {
        return res.status(404).json({ ok: false, message: "Gestionnaire non trouvé" });
      }

      res.json({ ok: true, message: "✏️ Gestionnaire modifié avec succès" });
    } catch (err) {
      console.error("❌ Erreur PUT /gestionnaires/:id :", err);
      res.status(500).json({ ok: false, message: "Erreur serveur" });
    }
  });

  return router;
};
