import { useState } from "react";

const CHAMPS = [
  ["motif", "Motif"],
  ["symptomes", "Symptômes"],
  ["etat_emotionnel", "État émotionnel"],
  ["evaluation", "Évaluation"],
  ["prescription", "Prescription"],
  ["plan_suivi", "Plan de suivi"],
];

export default function EditeurRapport({ rapport, onSave }) {
  const [valeurs, setValeurs] = useState(rapport);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(valeurs); }}>
      {CHAMPS.map(([k, label]) => (
        <div key={k} style={{ marginBottom: 12 }}>
          <label style={{ display: "block", fontWeight: 600 }}>{label}</label>
          <textarea
            value={valeurs[k] || ""}
            onChange={(e) => setValeurs({ ...valeurs, [k]: e.target.value })}
            rows={4}
            style={{ width: "100%" }}
          />
        </div>
      ))}
      <button type="submit">Valider et exporter</button>
    </form>
  );
}