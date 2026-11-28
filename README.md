# CURRENTLY

### Make household electricity easier to understand.

CURRENTLY is a voice-first household electricity assistant for estimating appliance use, keeping an eye on an electricity budget, and exploring how everyday usage affects a monthly bill. Built for the Scaler × Wispr Flow hackathon, it combines a responsive dashboard with a browser-based assistant that accepts voice or text commands.

> **Estimates, not meter readings.** CURRENTLY does not connect to physical smart meters or electricity providers. See [How estimates work](#how-estimates-work).

## The problem

Many households only see their electricity use after a bill arrives. It can be hard to tell which appliances contribute most, whether a monthly budget is likely to hold, or what a change in runtime might mean for cost.

## The approach

CURRENTLY turns appliance ratings and user-entered usage into a simple household estimate. People can ask questions, change a budget, log appliance hours, and review consumption and cost in one place. The assistant responds in text and can read its response aloud when the browser supports speech synthesis.

## Features

- **Voice-first assistant with text fallback:** submit commands by voice in supported browsers or type them at any time.
- **Consumption estimates:** see estimated monthly kWh from tracked appliance wattage and daily runtime, plus usage logged through the assistant.
- **Bill and budget tracking:** compare the estimate with a monthly budget and see remaining or over-budget amounts.
- **Appliance management:** add supported appliances and adjust their rated power and daily runtime.
- **AC usage cost planner:** explore the estimated energy and cost of additional AC hours without changing logged usage.
- **Usage insights:** review a consumption chart, compare with a sample previous-month figure, and see appliances ranked by estimated use.
- **English, Hindi, and Kannada:** these languages are available in the assistant's language setting and have command handling in the command engine. Speech recognition availability depends on the browser.
- **Responsive interface:** dashboard layouts adapt across screen sizes.
- **Local persistence:** household settings and assistant preferences are saved in the browser's `localStorage`.

## Screenshots

### Dashboard overview

The household snapshot brings estimated consumption, bill, budget and usage insights together.

![CURRENTLY dashboard overview](screenshots/dashboard.png.png)

### Voice assistant

Ask about household energy by voice or use the text command field.

![CURRENTLY voice assistant](screenshots/voice.png.png)

### Appliance management

Review tracked appliances and adjust the inputs used in household estimates.

![CURRENTLY appliance management](screenshots/appliances.png.png)

### AC cost planner

Explore the estimated cost of additional AC hours as a separate what-if calculation.

![CURRENTLY AC cost planner](screenshots/ac-planner.png.png)

### Budget tracking

Set a monthly limit and compare it with the estimated bill.

![CURRENTLY budget tracking](screenshots/budget.png.png)

## Try a command

The assistant recognizes commands such as:

| What to try | Example |
| --- | --- |
| Ask for the bill | `How much is my bill?` |
| Set a budget | `Set my budget to 2000 rupees.` |
| Ask what's left | `How much budget is left?` |
| Log appliance usage | `I used my AC for 3 hours.` |
| Check total use | `How much electricity did I use this month?` |
| Open usage details | `Show my usage.` |
| Add an appliance | `Add a refrigerator.` |

Hindi examples are also supported, including `मेरा बजट २००० रुपये कर दो` and `मैंने अपना एसी 3 घंटे चलाया`. Kannada command handling includes `ಈ ತಿಂಗಳ ವಿದ್ಯುತ್ ಬಿಲ್ ಎಷ್ಟು?` and `ನನ್ನ AC ಅನ್ನು 2 ಗಂಟೆ ಬಳಸಿದೆ`.

## How estimates work

For each appliance, the monthly estimate uses:

```text
rated watts × daily hours × 30 ÷ 1,000 + usage logged this month
```

The estimated bill uses a sample tariff of **₹8.40 per kWh**. Actual bills can differ because of utility tariffs, slab rates, taxes, billing periods, and real meter readings. The app does not retrieve live usage or billing data from a provider, smart meter, or connected device.

## Technology

- **UI:** React 19 and TypeScript
- **Build and development:** Vite
- **Styling:** Tailwind CSS v4 through its Vite plugin
- **Charts:** Recharts
- **Assistant:** local TypeScript command parsing and action handling; browser Web Speech APIs for speech recognition and spoken responses where available
- **Persistence:** browser `localStorage`; no application server or database
- **Container deployment:** multi-stage Docker build, with Nginx serving the production files through Docker Compose

## Architecture

```mermaid
flowchart LR
    User[Voice or text] --> UI[React dashboard and assistant]
    UI --> Engine[TypeScript command engine]
    Engine --> State[Household state and estimates]
    State --> UI
    State <--> Storage[Browser localStorage]
    UI --> Speech[Browser speech APIs]
    Source[Source and package lock] --> Build[Docker build: npm ci and Vite]
    Build --> Image[Nginx image with dist files]
    Image --> Compose[Docker Compose: localhost:8080]
```

The React app connects the dashboard and assistant in [`src/App.tsx`](src/App.tsx). The command parser returns responses and actions in [`src/features/assistant/commandEngine.ts`](src/features/assistant/commandEngine.ts); household calculations and sample values live in [`src/features/household/model.ts`](src/features/household/model.ts). [`src/features/household/useHousehold.ts`](src/features/household/useHousehold.ts) loads and saves household state in local storage. Browser speech recognition and speech synthesis are handled in [`src/components/VoiceAssistant.tsx`](src/components/VoiceAssistant.tsx).

For deployment, [`Dockerfile`](Dockerfile) installs the locked dependencies and builds the static app, then copies the build output into Nginx. [`docker-compose.yml`](docker-compose.yml) publishes Nginx on port 8080 and configures a health check. No application API, database, secret, or paid service is required to run the current app.

## Run locally

Prerequisites: Node.js 22 and npm.

```sh
npm ci
npm run dev
```

Open the URL Vite prints in the terminal, usually [http://localhost:5173](http://localhost:5173).

## Run with Docker Compose

Prerequisite: Docker with the Compose plugin, running on your machine. From the project directory:

```sh
docker compose up --build
```

Open [http://localhost:8080](http://localhost:8080). The first build downloads the Node and Nginx base images and installs npm dependencies inside the build container; Node does not need to be installed on the host. Stop the foreground service with `Ctrl+C`, or run `docker compose down` from the project directory.

### Voice input in a browser

Docker serves the web app; it does not provide microphone access or perform speech recognition. Voice input depends on the browser's `SpeechRecognition` or `webkitSpeechRecognition` implementation, microphone permission, and browser security rules. `localhost` is treated as a secure context by modern browsers; other deployments generally need HTTPS. If recognition is unavailable or permission is denied, use the text command field. Spoken replies depend separately on browser speech synthesis support.

## Validation

The project includes a Node.js command test suite at [`tests/commandEngine.test.mjs`](tests/commandEngine.test.mjs). It covers command parsing and state changes, estimate calculations, browser storage serialization, speech capability/error helpers, Hindi and Kannada examples, and the AC cost planner.

These checks were run against the current project:

```sh
npm run test:commands  # 14 tests passed
npm run lint           # passed
npm run build          # passed; Vite reports a large-chunk advisory
```

The production build completes. Vite currently reports that the generated JavaScript chunk exceeds its 500 kB advisory threshold. Docker image build and Compose startup were not verified in the development environment because the Docker CLI was unavailable there.

## Possible next steps

- Add user-configurable tariff assumptions and billing-period settings.
- Improve the trend view with more historical periods and user-entered readings.
- Add data export and import for household settings.
- Evaluate additional accessible input and speech support across browsers and devices.
- Explore opt-in provider or meter integrations if suitable hardware, APIs, and privacy requirements are established.
