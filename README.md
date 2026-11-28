# CURRENTLY

Voice first household electricity management assistant, built for the Scaler × Wispr Flow hackathon. The app estimates electricity use from appliance ratings and entered usage; it does not read a physical meter.

## Start with Docker

From the project directory, run:

```sh
docker compose up --build
```

Then open [http://localhost:8080](http://localhost:8080). Compose builds the production app and serves it with Nginx. Stop it with `Ctrl+C`; use `docker compose down` to remove the stopped container.

No host Node installation is needed. Docker must be installed and running. The first build needs access to download the Node and Nginx base images and install the locked npm dependencies.

## Voice and text

Text commands work in the browser without microphone access. Voice input uses the browser's Web Speech `SpeechRecognition` API (or its WebKit-prefixed version), which is available only in some browsers and may need a secure context and microphone permission. `localhost` is treated as a secure context by modern browsers. Docker serves the web app; it does not provide speech recognition or microphone access. Spoken replies use browser speech synthesis where supported. English, Hindi, and Kannada options remain available.

## Development and checks

```sh
npm ci
npm run dev
npm run test:commands
npm run lint
npm run build
```

Open the local URL printed by Vite during development (usually `http://localhost:5173`).

## Stack

- React + TypeScript
- Vite and Tailwind CSS v4
- Browser localStorage for household data and preferences
- Nginx for the Docker production web server
