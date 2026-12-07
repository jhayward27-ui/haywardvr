# haywardvr

My project is going to be VR related.

## Voice Trivia

A single-page trivia game for a computer microphone and speakers. There is no server and no build step. Questions are read aloud, spoken answers are transcribed in the browser, and scores stay in `localStorage`.

Open `index.html` in Chrome and allow the microphone. You can type an answer if voice is unavailable.

Chrome's speech recognition sends microphone audio to its speech service, so voice answers need a connection. If recognition will not start from a `file://` page, serve this folder and open the local site:

```bash
python3 -m http.server
```

Then visit `http://localhost:8000`.
