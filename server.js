const express = require("express");
const cors = require("cors");
const mysql = require("mysql2/promise");
require("dotenv").config(); // pour charger .env en local

const app = express();
app.use(cors());
app.use(express.json());

// =========================
// Connexion à MySQL avec pool
// =========================
let db;

(async () => {
  try {
    db = await mysql.createPool({
      host: process.env.DB_HOST || "localhost",
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME || "gestion_depenses",
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      port: process.env.DB_PORT || 3306,
    });

    // Test de connexion
    const connection = await db.getConnection();
    console.log("✅ Connecté à MySQL avec succès");
    connection.release();

    // =========================
    //       ROUTES API
    // =========================

    // --- Dépenses ---
    app.post("/api/depenses", async (req, res) => {
      try {
        const {
          nom,
          prix_unitaire,
          quantite,
          date,
          compte_numero,
          compte_intitule,
          type_depense,
          type_depense_libelle,
          entrepriseId,
        } = req.body;

        if (!nom || !prix_unitaire || !quantite || !date || !compte_numero || !entrepriseId) {
          return res.status(400).json({ message: "⚠️ Champs manquants." });
        }

        const montantNouvelleDepense = Number(prix_unitaire) * Number(quantite);

        // Total des dépenses
        const [depenseResult] = await db.query(
          `SELECT SUM(prix_unitaire * quantite) AS totalDepenses 
           FROM depenses WHERE entrepriseId = ?`,
          [entrepriseId]
        );
        const totalDepenses = depenseResult[0].totalDepenses || 0;

        // Total des ventes
        const [ventesResult] = await db.query(
          `SELECT montant, type_paiement 
           FROM ventes WHERE entrepriseId = ?`,
          [entrepriseId]
        );

        let totalVentes = 0;
        let totalCredits = 0;

        ventesResult.forEach((v) => {
          const montant = Number(v.montant || 0);
          totalVentes += montant;

          if (
            v.type_paiement &&
            v.type_paiement
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .toLowerCase()
              .includes("credit")
          ) {
            totalCredits += montant;
          }
        });

        const recette = totalVentes - totalCredits;
        const soldeDisponible = recette - totalDepenses;

        if (soldeDisponible < montantNouvelleDepense) {
          return res.status(400).json({
            ok: false,
            message: `⚠️ Solde insuffisant (${soldeDisponible.toLocaleString(
              "fr-FR"
            )} FCFA) pour couvrir la dépense (${montantNouvelleDepense.toLocaleString("fr-FR")} FCFA).`,
          });
        }

        await db.query(
          `INSERT INTO depenses
            (nom, prix_unitaire, quantite, date, compte_numero, compte_libelle, detail_numero, detail_libelle, entrepriseId)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            nom,
            prix_unitaire,
            quantite,
            date,
            compte_numero,
            compte_intitule,
            type_depense,
            type_depense_libelle,
            entrepriseId,
          ]
        );

        res.json({ ok: true, message: "✅ Dépense ajoutée avec succès" });
      } catch (err) {
        console.error("❌ Erreur API POST /api/depenses:", err);
        res.status(500).json({ message: "Erreur serveur (dépenses)" });
      }
    });

    app.get("/api/depenses/:entrepriseId", async (req, res) => {
      try {
        const { entrepriseId } = req.params;
        const [rows] = await db.execute(
          `SELECT id, nom, prix_unitaire, quantite, montant, date 
           FROM depenses WHERE entrepriseId = ? ORDER BY date DESC`,
          [entrepriseId]
        );
        res.json(rows);
      } catch (err) {
        console.error("❌ Erreur API GET /api/depenses :", err);
        res.status(500).json({ message: "Erreur serveur" });
      }
    });

    app.delete("/api/depenses/:id/:entrepriseId", async (req, res) => {
      try {
        const { id, entrepriseId } = req.params;

        const [result] = await db.query(
          "DELETE FROM depenses WHERE id = ? AND entrepriseId = ?",
          [id, entrepriseId]
        );

        if (result.affectedRows === 0) {
          return res.status(404).json({ error: "Dépense non trouvée ou non autorisée" });
        }

        res.json({ message: "✅ Dépense supprimée avec succès" });
      } catch (err) {
        console.error("❌ Erreur suppression dépense :", err);
        res.status(500).json({ error: "Erreur serveur" });
      }
    });

    // --- Budget ---
    app.post("/api/budget", async (req, res) => {
      try {
        const { montant, mois, annee, date_creation } = req.body;

        const [existing] = await db.execute(
          "SELECT id FROM budget WHERE mois = ? AND annee = ? LIMIT 1",
          [mois, annee]
        );

        if (existing.length > 0) {
          return res.status(409).json({
            message: "⚠️ Un budget existe déjà pour ce mois et cette année",
            budgetId: existing[0].id,
          });
        }

        const [result] = await db.execute(
          "INSERT INTO budget (montant, mois, annee, date_creation) VALUES (?, ?, ?, ?)",
          [montant, mois, annee, date_creation]
        );

        res.json({ message: "✅ Budget ajouté avec succès", id: result.insertId });
      } catch (err) {
        console.error("❌ Erreur API POST /api/budget :", err);
        res.status(500).json({ message: "Erreur serveur" });
      }
    });

    app.get("/api/budget", async (req, res) => {
      try {
        const [rows] = await db.execute(
          "SELECT id, montant, mois, annee, date FROM budget ORDER BY annee DESC, mois DESC"
        );
        res.json(rows);
      } catch (err) {
        console.error("❌ Erreur API GET /api/budget :", err);
        res.status(500).json({ message: "Erreur serveur" });
      }
    });

    // --- Comptes ---
    app.get("/api/comptes", async (req, res) => {
      try {
        const [rows] = await db.query(
          "SELECT id, numero_compte, intitule FROM compte ORDER BY numero_compte ASC"
        );
        res.json(rows);
      } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Erreur serveur (comptes)" });
      }
    });

    app.get("/api/comptes/:numero/details", async (req, res) => {
      try {
        const { numero } = req.params;
        const [compteRow] = await db.query(
          "SELECT id FROM compte WHERE numero_compte = ? LIMIT 1",
          [numero]
        );
        if (!compteRow.length) return res.json([]);

        const compteId = compteRow[0].id;
        const [details] = await db.query(
          "SELECT id, compte_id, numero_detail, description FROM detail WHERE compte_id = ? ORDER BY numero_detail ASC",
          [compteId]
        );
        res.json(details);
      } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Erreur serveur (détails)" });
      }
    });

    // --- Routes externes ---
    const salesRoutes = require("./routes/sales");
    app.use("/api/sales", salesRoutes);

    const entrepriseRoutes = require("./routes/entreprise")(db);
    app.use("/api/entreprise", entrepriseRoutes);

    const gestionnaireRoutes = require("./routes/gestionnaires")(db);
    app.use("/api/gestionnaires", gestionnaireRoutes);

    const produitsRoutes = require("./routes/produits")(db);
    app.use("/api/produits", produitsRoutes);

    const stocksRoutes = require("./routes/stocks")(db);
    app.use("/api/stocks", stocksRoutes);

    const authRoutes = require("./routes/auth")(db);
    app.use("/api/auth", authRoutes);

    // =========================
    // LANCEMENT SERVEUR
    // =========================
    const PORT = process.env.PORT || 5000;
    app.listen(PORT, () => {
      console.log(`🚀 Serveur démarré sur http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("❌ Erreur connexion MySQL :", err);
    process.exit(1);
  }
})();
