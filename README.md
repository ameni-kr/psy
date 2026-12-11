# Comptes rendus psychiatriques — transcription et rapport structuré en local

Application **100 % locale** qui transforme l'enregistrement audio d'une consultation psychiatrique en **compte rendu structuré en français** (6 champs), relu, corrigé et validé par le médecin, puis exporté en PDF.

- Transcription : **Faster-Whisper** (CPU, int8)
- Rédaction : **Ollama** + **Qwen 2.5 1.5B Instruct** (quantifié Q4_K_M)
- Backend : **FastAPI** + **SQLite** · Frontend : **React** (Vite)
- Conçu pour un PC Windows modeste : **8 Go de RAM, sans GPU**. Un seul traitement à la fois.

> ⚠️ **Données fictives uniquement.** Le jeu de données fourni (`dataset/`) est entièrement inventé, médicaments et doses compris. L'application **n'est pas prête pour des données de patients réels** (voir [Sécurité](#sécurité)).

---

## Sommaire

1. [Architecture](#architecture)
2. [Fonctionnalités](#fonctionnalités)
3. [Sécurité](#sécurité)
4. [Installation pas à pas (Windows / PowerShell)](#installation-pas-à-pas-windows--powershell)
5. [Premier test, du fichier audio au PDF](#premier-test-du-fichier-audio-au-pdf)
6. [Tests, lint et build](#tests-lint-et-build)
7. [Évaluation sur le jeu de données](#évaluation-sur-le-jeu-de-données)
8. [Personnaliser les modèles](#personnaliser-les-modèles)
9. [Fine-tuning (affinage)](#fine-tuning-affinage)
10. [Dépannage](#dépannage)
11. [Structure du projet](#structure-du-projet)
12. [API](#api)
13. [Variables d'environnement](#variables-denvironnement)
14. [Licence](#licence)

---

## Architecture

```mermaid
flowchart LR
    U[Médecin<br/>navigateur] -->|HTTP :5173| F[Frontend React<br/>Vite]
    F -->|REST + jeton Bearer<br/>:8000| B[API FastAPI]
    B <--> DB[(SQLite<br/>data/psychiatrie.db)]
    B <--> FS[[Fichiers audio<br/>data/uploads/]]
    B -->|file d'attente| W[Worker<br/>1 tâche à la fois]
    W --> FF[FFmpeg<br/>normalisation 16 kHz mono]
    FF --> WH[Faster-Whisper<br/>base · CPU · int8]
    WH --> OL[Ollama :11434<br/>qwen2.5:1.5b-instruct-q4_K_M]
    OL -->|JSON 6 champs| W
    W --> DB
    B -->|PDF fpdf2| F
```

Parcours : **connexion → import audio → traitement en arrière-plan (normalisation → transcription → génération) → relecture (transcription + lecteur audio + rapport éditable) → brouillon → validation → PDF.**

Les 6 champs du rapport : `motif`, `symptomes`, `etat_emotionnel`, `evaluation`, `prescription`, `plan_suivi`. Une information absente de la transcription est notée « Non mentionné ».

## Fonctionnalités

- Connexion par e-mail / mot de passe, rôles **admin** et **clinician** (médecin).
- Import d'un enregistrement (wav, mp3, m4a, ogg, webm, flac — 200 Mo max).
- Traitement en arrière-plan avec suivi de progression (étape + pourcentage).
- Relecture : transcription, lecture de l'audio, rapport modifiable champ par champ.
- Les modifications du médecin sont protégées : une régénération ne les écrase pas sans confirmation explicite.
- Validation du rapport (horodatée, avec l'auteur) puis export **PDF** ; un rapport validé est verrouillé (seul un admin peut le rouvrir).
- Administration : gestion des comptes, journal d'audit.
- Scripts : import du jeu de données de démonstration, évaluation (WER/CER, F1 par champ), test d'Ollama.

## Sécurité

Ce qui est en place :

- **Authentification** : mots de passe hachés avec `scrypt` (bibliothèque standard), jetons signés HMAC-SHA256, expiration (8 h par défaut). Verrouillage après 5 échecs en 15 minutes.
- **Rôles** : `admin` (voit tout, gère les comptes, rouvre un rapport validé) et `clinician` (ne voit que **ses** consultations).
- **Propriété** : chaque consultation appartient à un utilisateur ; une consultation d'un autre médecin renvoie 404.
- **Audit** : chaque action qui modifie des données, chaque accès audio et chaque export PDF est journalisé (utilisateur, action, IP, date).
- **Tout reste en local** : aucune donnée n'est envoyée à un service externe (Whisper et Ollama tournent sur la machine).

Ce qui manque **avant tout usage avec des données réelles** :

- Hébergement certifié **HDS** (France) ou équivalent local, et analyse d'impact (**AIPD/RGPD**).
- **HTTPS** (reverse proxy avec TLS) ; aujourd'hui l'API est en HTTP sur `localhost`.
- **Chiffrement au repos** de la base et des fichiers audio (BitLocker au minimum), sauvegardes chiffrées.
- Politique de conservation et de suppression des enregistrements, consentement du patient.
- Authentification forte (2FA), rotation de `SECRET_KEY`, révocation de jetons.
- Journal d'audit infalsifiable et exporté hors de la machine.
- Revue de sécurité indépendante et validation clinique de la qualité des rapports.

---

## Installation pas à pas (Windows / PowerShell)

Toutes les commandes se tapent dans **Windows PowerShell**. Les blocs indiquent le dossier de départ.

### 1. Prérequis

```powershell
winget install -e --id Python.Python.3.11
winget install -e --id OpenJS.NodeJS.LTS
winget install -e --id Git.Git
winget install -e --id Gyan.FFmpeg
winget install -e --id Ollama.Ollama
```

**Fermez puis rouvrez PowerShell** (pour recharger le `PATH`), puis vérifiez :

```powershell
python --version    # Python 3.10 ou plus (3.11 recommandé)
node --version      # v20 ou plus
npm --version
git --version
ffmpeg -version
ollama --version
```

### 2. Récupérer le projet

```powershell
git clone <URL_DU_DEPOT> psy
cd psy
```

Vérification automatique de l'environnement (à relancer à tout moment) :

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\check-env.ps1
```

### 3. Backend : environnement Python

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

> Si `Activate.ps1` est bloqué (« l'exécution de scripts est désactivée »), voir [Dépannage](#dépannage).

### 4. Configuration (`backend/.env`)

```powershell
Copy-Item .env.example .env
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Ouvrez `backend\.env` (`notepad .env`) et renseignez :

- `SECRET_KEY=` la valeur générée ci-dessus ;
- `FIRST_ADMIN_EMAIL=` et `FIRST_ADMIN_PASSWORD=` (10 caractères minimum) pour créer automatiquement le premier administrateur au démarrage.

Toutes les variables sont décrites dans [Variables d'environnement](#variables-denvironnement).

### 5. Modèles

Ollama s'installe comme une application qui démarre en arrière-plan (icône dans la barre des tâches). Téléchargez le modèle de rédaction (~1 Go) :

```powershell
ollama pull qwen2.5:1.5b-instruct-q4_K_M
ollama list
```

Pré-téléchargez le modèle Whisper (~150 Mo, sinon il est téléchargé au premier traitement) — dans `backend/`, venv activé :

```powershell
python -c "from faster_whisper import WhisperModel; WhisperModel('base', device='cpu', compute_type='int8'); print('Whisper prêt')"
```

Testez Ollama depuis l'application :

```powershell
python -m app.scripts.check_ollama
```

### 6. Base de données et premier administrateur

Les tables sont créées automatiquement au démarrage du backend. Pour les créer à la main :

```powershell
python -m app.scripts.init_db
```

Si vous n'avez pas renseigné `FIRST_ADMIN_*` dans `.env`, créez l'administrateur en ligne de commande :

```powershell
python -m app.scripts.create_user --email admin@example.com --password "ChangezMoi-2026" --name "Dr Admin" --role admin
```

Pour un médecin : même commande avec `--role clinician`.

### 7. Données de démonstration (facultatif)

Importe les 19 enregistrements fictifs de `dataset/` (le cas 010 n'a pas d'audio et est ignoré). Le propriétaire doit exister :

```powershell
python -m app.scripts.seed_dataset --owner-email admin@example.com
```

Options :

- `--with-reports` : importe aussi les rapports de référence (marqués `seed`, non validés) pour explorer l'interface sans attendre la génération ;
- `--reset` : supprime d'abord **uniquement** les consultations importées précédemment (jamais vos données).

Les fichiers audio sont copiés dans `data/uploads/` ; `dataset/` n'est jamais modifié.

### 8. Frontend

Dans un **nouveau** terminal, depuis la racine du dépôt :

```powershell
cd frontend
Copy-Item .env.example .env
npm ci
```

### 9. Démarrer

**Option rapide** (ouvre deux fenêtres, démarre Ollama s'il ne répond pas) — depuis la racine du dépôt :

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-dev.ps1
```

**Option manuelle** :

```powershell
# Terminal 1 — dossier backend/
.\venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --port 8000
```

```powershell
# Terminal 2 — dossier frontend/
npm run dev
```

Si Ollama n'est pas lancé : `ollama serve` dans un troisième terminal.

### 10. Adresses

- Application : <http://localhost:5173>
- API : <http://localhost:8000>
- Documentation interactive de l'API : <http://localhost:8000/docs>
- État des services : <http://localhost:8000/health> (`"ollama": true` attendu)

Connectez-vous avec l'e-mail et le mot de passe de l'administrateur, puis changez le mot de passe depuis votre profil.

---

## Premier test, du fichier audio au PDF

1. Ouvrez <http://localhost:5173> et connectez-vous avec le compte administrateur.
2. Cliquez sur **Nouvelle consultation** : nom du patient (obligatoire), prénom, date de naissance, date de consultation, puis déposez un fichier audio dans la zone prévue (par exemple `datasetudio.wav`).
3. Laissez **Lancer la génération** activé et cliquez sur **Créer la consultation**. Le suivi affiche *Normalisation → Transcription → Génération* avec une barre de progression. Comptez **plusieurs minutes** sur un PC modeste (la transcription est l'étape la plus longue).
4. À la fin (statut *Rapport généré*), ouvrez la consultation : lecteur audio, transcription et les 6 sections du rapport s'affichent. En cas d'échec, **Relancer le traitement**.
5. Corrigez les sections si besoin puis **Enregistrer le brouillon** (ou `Ctrl+S`). Le rapport passe en source « médecin » et ne sera plus écrasé sans confirmation.
6. Cliquez sur **Valider** et confirmez : le rapport est verrouillé, avec la date et l'auteur de la validation (un admin peut **Rouvrir**).
7. Cliquez sur **Télécharger le PDF**.
8. (Admin) Consultez le **journal d'audit** : chaque étape ci-dessus y figure.

---

## Tests, lint et build

```powershell
# backend/ (venv activé)
pip install -r requirements-dev.txt
python -m pytest -q
python -m compileall -q app
```

```powershell
# frontend/
npm run lint
npm run build
```

L'intégration continue (`.github/workflows/ci.yml`) exécute les mêmes étapes (Python 3.11, Node 20) à chaque push sur `main` et sur les pull requests.

---

## Évaluation sur le jeu de données

Le jeu de données `dataset/` contient 20 dialogues fictifs (19 avec audio), en français et en mélange **tunisien/français** (`langue = tn`), avec la transcription de référence (`transcriptions/<cas>.txt`) et le rapport attendu (`rapports/<cas>.json`).

L'évaluation apparie chaque consultation à son cas via `case_id` (rempli par `seed_dataset`) et calcule :

- **WER / CER** (jiwer) de la transcription Whisper, après normalisation (minuscules, ponctuation et noms des locuteurs retirés) ;
- **F1 de recouvrement de mots** par champ du rapport ;
- **accord « Non mentionné »** : proportion des champs où le modèle et la référence s'accordent sur l'absence d'information ;
- une synthèse **par langue** (français / tunisien-français).

Les rapports importés avec `--with-reports` (source `seed`) sont exclus du calcul.

```powershell
# backend/ (venv activé, Ollama lancé)
python -m app.scripts.seed_dataset --owner-email admin@example.com
python -m app.scripts.evaluate --cases 001,004 --run      # exécute le pipeline sur ces cas puis évalue
python -m app.scripts.evaluate --out results.csv          # évalue tout ce qui a déjà été traité
```

Options : `--cases 001,002`, `--limit N`, `--run` (lance le pipeline sur les cas importés sans transcription ; **long** sur CPU), `--out fichier.csv|.json`.

Pour lancer le pipeline hors API : `python -m app.scripts.run_pipeline --cases 001,002` (ou `--ids 3 4`).

Pour régénérer `dataset/` à partir des fichiers `dialogues*.json` : `python build_dataset.py` depuis la racine du dépôt (les audios restent à enregistrer à la main).

---

## Personnaliser les modèles

### Modifier le prompt

Le prompt système est dans `backend/app/services/llm_service.py` (constante `SYSTEM_PROMPT`). C'est lui qui est envoyé à chaque génération.

### Modèle Ollama personnalisé (`ollama/Modelfile`)

Le fichier `ollama/Modelfile` part de `qwen2.5:1.5b-instruct-q4_K_M` avec une température basse (0.1), un contexte de 4096 jetons et un prompt système en français. Depuis la racine du dépôt :

```powershell
ollama create psy-rapport -f ollama/Modelfile
ollama run psy-rapport "Bonjour"
```

Puis dans `backend\.env` : `OLLAMA_MODEL=psy-rapport`, et redémarrez le backend.

> Le backend envoie son propre `SYSTEM_PROMPT` à chaque requête, ce qui remplace le `SYSTEM` du Modelfile. Le Modelfile sert surtout à fixer les paramètres (`num_ctx`, température) et à préparer un modèle affiné.

### Un modèle plus grand

Avec 8 Go de RAM, Qwen 2.5 **3B** reste possible (plus lent, ~2 Go) :

```powershell
ollama pull qwen2.5:3b-instruct-q4_K_M
```

`OLLAMA_MODEL=qwen2.5:3b-instruct-q4_K_M` dans `backend\.env`. Fermez les autres applications pendant la génération.

### Whisper plus précis

`WHISPER_MODEL=small` dans `backend\.env` : meilleure transcription (surtout pour le tunisien/français), mais environ 2 à 3 fois plus lent que `base` et ~1 Go de RAM en plus. `medium` et `large-v3` sont déconseillés sans GPU.

---

## Fine-tuning (affinage)

Soyons honnêtes : **l'affinage n'est pas faisable sur le PC cible** (8 Go de RAM, sans GPU). Il faut un GPU NVIDIA (16 Go de VRAM ou plus conseillés), par exemple une machine louée à l'heure (RunPod, Vast.ai, Lambda, Colab Pro…).

Démarche :

1. **Données** : des paires *transcription → rapport JSON (6 champs)*. Les 20 dialogues fictifs ne suffisent pas ; visez plusieurs centaines d'exemples relus par des cliniciens (et anonymisés).
2. **Affinage LoRA / QLoRA** de `Qwen/Qwen2.5-1.5B-Instruct` (ou 3B) avec [Unsloth](https://github.com/unslothai/unsloth) ou [LLaMA-Factory](https://github.com/hiyouga/LLaMA-Factory), au format conversationnel, avec le même prompt système que l'application.
3. **Export en GGUF** quantifié (`q4_K_M`) — Unsloth le fait directement, sinon `llama.cpp` (`convert_hf_to_gguf.py` puis `llama-quantize`).
4. **Import dans Ollama** sur le PC : copiez `model.gguf` dans `ollama/`, remplacez la première ligne du Modelfile par `FROM ./model.gguf`, puis :

   ```powershell
   ollama create psy-rapport -f ollama/Modelfile
   ```

5. `OLLAMA_MODEL=psy-rapport`, puis mesurez le gain avec `python -m app.scripts.evaluate` **sur des cas non vus pendant l'affinage**.

---

## Dépannage

**`Activate.ps1` ne peut pas être chargé (exécution de scripts désactivée)**

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Ou, sans changer la politique : `.\venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000`.

**Port 8000 ou 5173 déjà utilisé**

```powershell
Get-NetTCPConnection -LocalPort 8000 -State Listen | Select-Object OwningProcess
Get-Process -Id <PID>
```

Fermez ce programme, ou changez de port : `python -m uvicorn app.main:app --reload --port 8001` et `VITE_API_URL=http://localhost:8001` dans `frontend\.env`.

**`ffmpeg` introuvable** : rouvrez PowerShell après `winget install`, vérifiez `ffmpeg -version`. Sinon ajoutez le dossier `bin` de FFmpeg au `PATH` (Paramètres → Variables d'environnement) et redémarrez le terminal **et** le backend.

**Ollama ne répond pas** (`/health` renvoie `"ollama": false`) : lancez l'application Ollama ou `ollama serve`, puis testez `curl.exe http://localhost:11434/api/tags`.

**`model not found`** : `ollama list` doit afficher exactement la valeur de `OLLAMA_MODEL`. Sinon `ollama pull qwen2.5:1.5b-instruct-q4_K_M`.

**Génération très lente, PC qui rame, échec par délai** :

- fermez navigateur, Teams, etc. pendant le traitement ;
- gardez `WHISPER_MODEL=base` et le modèle 1.5B ;
- `OLLAMA_KEEP_ALIVE=0` libère la RAM après chaque génération ;
- augmentez `OLLAMA_TIMEOUT` (secondes) si la génération est coupée ;
- découpez les très longs enregistrements.

**Erreur CORS dans la console du navigateur** : `CORS_ORIGINS` dans `backend\.env` doit contenir l'adresse exacte du frontend (`http://localhost:5173`, et non `127.0.0.1`), puis redémarrez le backend.

**Déconnecté après un redémarrage du backend** : renseignez `SECRET_KEY` dans `backend\.env` (étape 4) pour que les jetons restent valides.

**Repartir d'une base vide** (efface **toutes** les données locales) : arrêtez le backend, supprimez `backend\data\psychiatrie.db` et le contenu de `backend\data\uploads\`, puis redémarrez.

---

## Structure du projet

```text
psy/
├── backend/
│   ├── app/
│   │   ├── main.py              # application FastAPI, CORS, démarrage du worker
│   │   ├── config.py            # paramètres (variables d'environnement / .env)
│   │   ├── database.py          # moteur SQLite, session
│   │   ├── models.py            # Patient, Consultation, Rapport
│   │   ├── auth_models.py       # User, AuditLog
│   │   ├── security.py          # mots de passe, jetons, rôles, audit
│   │   ├── schemas.py           # schémas Pydantic de l'API
│   │   ├── worker.py            # file de traitement (1 tâche à la fois)
│   │   ├── routers/             # auth, users, audit, consultations
│   │   ├── services/            # audio (FFmpeg), whisper, llm (Ollama), pdf, pipeline
│   │   └── scripts/             # init_db, create_user, seed_dataset, evaluate, run_pipeline, check_ollama
│   ├── tests/                   # pytest
│   ├── data/                    # base SQLite + audios (non versionnés)
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   └── .env.example
├── frontend/
│   ├── src/                     # application React
│   ├── package.json
│   └── .env.example
├── dataset/                     # données FICTIVES : audio/, transcriptions/, rapports/, metadata.csv
├── ollama/Modelfile             # modèle personnalisé psy-rapport
├── scripts/                     # check-env.ps1, start-dev.ps1
├── build_dataset.py             # génère dataset/ depuis dialogues*.json
├── dialogues*.json              # dialogues sources du jeu de données
└── .github/workflows/ci.yml
```

---

## API

Toutes les routes sauf `/health` et `/auth/login` exigent l'en-tête `Authorization: Bearer <jeton>`. Les erreurs sont renvoyées sous la forme `{"detail": "message en français"}`. Documentation complète : <http://localhost:8000/docs>.

| Méthode | Route | Rôle | Description |
|---|---|---|---|
| GET | `/health` | — | État de l'API, d'Ollama et des modèles |
| POST | `/auth/login` | — | Connexion `{email, password}` → jeton |
| GET | `/auth/me` | tous | Utilisateur courant |
| POST | `/auth/change-password` | tous | `{current_password, new_password}` (10 caractères min.) |
| GET | `/users` | admin | Liste des comptes |
| POST | `/users` | admin | Créer un compte `{email, full_name, password, role}` |
| PATCH | `/users/{id}` | admin | Modifier nom, rôle, activation, mot de passe |
| GET | `/audit?limit=100&offset=0` | admin | Journal d'audit |
| GET | `/consultations?statut=&q=` | tous | Liste (un médecin ne voit que les siennes) |
| POST | `/consultations` | tous | Multipart : `patient_nom`, `patient_prenom`, `patient_date_naissance`, `date_consultation`, `audio` |
| GET | `/consultations/{id}` | propriétaire / admin | Détail : transcription, rapport, statut du traitement |
| GET | `/consultations/{id}/audio` | propriétaire / admin | Fichier audio |
| POST | `/consultations/{id}/generer?force=false` | propriétaire / admin | Lance le traitement (202) |
| GET | `/consultations/{id}/job` | propriétaire / admin | Progression du traitement |
| PUT | `/consultations/{id}/rapport` | propriétaire / admin | Enregistre le brouillon (6 champs) |
| POST | `/consultations/{id}/valider` | propriétaire / admin | Valide le rapport |
| POST | `/consultations/{id}/rouvrir` | admin | Annule la validation |
| GET | `/consultations/{id}/pdf` | propriétaire / admin | PDF (rapport validé uniquement) |
| DELETE | `/consultations/{id}` | propriétaire / admin | Supprime la consultation et ses fichiers |

Statuts d'une consultation : `en_attente`, `en_file`, `normalisation`, `transcription`, `generation`, `rapport_genere`, `valide`, `echec`.

---

## Variables d'environnement

Backend : `backend/.env` (modèle : `backend/.env.example`).

| Variable | Défaut | Rôle |
|---|---|---|
| `ENVIRONMENT` | `development` | `production` rend `SECRET_KEY` obligatoire |
| `SECRET_KEY` | *(générée automatiquement en développement)* | Clé de signature des jetons — **à définir** |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `480` | Durée de validité d'une session |
| `CORS_ORIGINS` | `http://localhost:5173` | Origines autorisées, séparées par des virgules |
| `FIRST_ADMIN_EMAIL` | *(vide)* | Premier admin créé si aucun utilisateur |
| `FIRST_ADMIN_PASSWORD` | *(vide)* | Son mot de passe (10 caractères min.) |
| `FIRST_ADMIN_NAME` | `Administrateur` | Son nom affiché |
| `DATABASE_URL` | `sqlite:///./data/psychiatrie.db` | Base de données (relative à `backend/`) |
| `UPLOAD_DIR` | `./data/uploads` | Stockage des audios |
| `MAX_UPLOAD_MB` | `200` | Taille maximale d'un fichier audio |
| `WHISPER_MODEL` | `base` | `tiny`, `base`, `small`, `medium`, `large-v3` |
| `WHISPER_DEVICE` | `cpu` | `cpu` ou `cuda` |
| `WHISPER_COMPUTE_TYPE` | `int8` | `int8` sur CPU, `float16` sur GPU |
| `OLLAMA_URL` | `http://localhost:11434` | Adresse du serveur Ollama |
| `OLLAMA_MODEL` | `qwen2.5:1.5b-instruct-q4_K_M` | Modèle de rédaction |
| `OLLAMA_KEEP_ALIVE` | `0` | Durée de maintien en RAM (0 = déchargé aussitôt) |
| `OLLAMA_TIMEOUT` | `600` | Délai max d'une génération (secondes) |

Frontend : `frontend/.env` (modèle : `frontend/.env.example`).

| Variable | Défaut | Rôle |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000` | Adresse de l'API |

---

## Licence

À définir. En attendant, tous droits réservés. Le jeu de données est fictif et fourni uniquement pour les tests.
