// frontend/src/App.jsx
import { useEffect, useState } from "react";
import { API } from "./api";
import EditeurRapport from "./components/EditeurRapport";

export default function App() {
  const [consultations, setConsultations] = useState([]);
  const [selection, setSelection] = useState(null);
  const [rapport, setRapport] = useState(null);

  useEffect(() => {
    API.get("/consultations/").then(r => setConsultations(r.data));
  }, []);

  const generer = async (id) => {
    const r = await API.post(`/consultations/${id}/generer`);
    setRapport(r.data.rapport);
    setSelection(id);
  };

  return (
    <div style={{ padding: 24, fontFamily: "system-ui" }}>
      <h1>Comptes rendus psychiatriques</h1>
      <ul>
        {consultations.map(c => (
          <li key={c.id}>
            #{c.id} — {c.statut}{" "}
            <button onClick={() => generer(c.id)}>Générer</button>
          </li>
        ))}
      </ul>
      {rapport && (
        <EditeurRapport
          rapport={rapport}
          onSave={(r) => console.log("à envoyer au backend :", r)}
        />
      )}
    </div>
  );
}