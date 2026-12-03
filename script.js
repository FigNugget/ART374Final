//test

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
    addDoc,
    collection,
    doc,
    getFirestore,
    onSnapshot,
    updateDoc,
    runTransaction
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// Copy this config from Firebase Console > Project settings > Your apps.
const firebaseConfig = {
    apiKey: "AIzaSyCdyApqw3a2JzySUhHjc7R3dO1bFUGNnGI",
    authDomain: "finalproj-a45fc.firebaseapp.com",
    projectId: "finalproj-a45fc",
    storageBucket: "finalproj-a45fc.firebasestorage.app",
    messagingSenderId: "421329277372",
    appId: "1:421329277372:web:a4df8d47df76e4992e5bb9"
};

const form = document.getElementById('songForm');
const board = document.getElementById('songBoard');
const hint = document.getElementById('boardHint');
const count = document.getElementById('songCount');
const status = document.getElementById('connectionStatus');
const nameInput = document.getElementById('songName');
const genreInput = document.getElementById('genre');
const artistInput = document.getElementById('artist');
const configIsReady = Object.values(firebaseConfig).every(
    (value) => value && !value.startsWith('YOUR_')
);

let songs = [];
let db;

let genreColors = new Map();
const genreColorChecks = new Map();
const genreSuggestions = document.getElementById('genreSuggestions');

function genreKey(genre) {
    let normalized = genre
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, ' ');

    if (normalized === 'inde rock') {
        normalized = 'indie rock';
    }

    return encodeURIComponent(normalized);
}

function randomGenreColor() {
    return `hsl(${Math.floor(Math.random() * 360)}, 65%, 55%)`;
}

function ensureGenreColor(genre) {
    const key = genreKey(genre);
    if (genreColors.has(key)) return Promise.resolve();
    if (genreColorChecks.has(key)) return genreColorChecks.get(key);

    const genreRef = doc(db, 'genres', key);
    const check = runTransaction(db, async (transaction) => {
        const genreSnapshot = await transaction.get(genreRef);
        if (!genreSnapshot.exists()) {
            transaction.set(genreRef, {
                name: genre.trim(),
                color: randomGenreColor()
            });
        }
    }).catch((error) => {
        genreColorChecks.delete(key);
        throw error;
    });

    genreColorChecks.set(key, check);
    return check;
}

function updateGenreSuggestions() {
    const uniqueGenres = new Map();

    songs.forEach((song) => {
        const key = genreKey(song.genre);
        if (!uniqueGenres.has(key)) uniqueGenres.set(key, song.genre);
    });

    genreSuggestions.replaceChildren(
        ...[...uniqueGenres.values()].sort().map((genre) => {
            const option = document.createElement('option');
            option.value = genre;
            return option;
        })
    );
}

function setStatus(message, state) {
    status.textContent = message;
    status.dataset.state = state;
}

function genreColor(genre) {
    return genreColors.get(genreKey(genre)) || '#8171cf';
}

function updateCount() {
    count.textContent = `${songs.length} ${songs.length === 1 ? 'song' : 'songs'}`;
    hint.hidden = songs.length > 0;
}

function createPin(song) {
    const pin = document.createElement('button');
    const dot = document.createElement('span');
    const label = document.createElement('span');
    const name = document.createElement('span');
    const genre = document.createElement('span');
    const artist = document.createElement('span');



    pin.type = 'button';
    pin.className = 'song-pin';
    pin.setAttribute('aria-label', `${song.name}, ${song.genre}. Drag to move.`);
    pin.style.left = `${song.x}%`;
    pin.style.top = `${song.y}%`;

    dot.className = 'pin-dot';
    dot.style.backgroundColor = genreColor(song.genre);
    label.className = 'pin-label';
    name.className = 'pin-name';
    name.textContent = song.name;
    genre.className = 'pin-genre';
    genre.textContent = song.genre;
    artist.className = 'pin-artist';
    artist.textContent = song.artist || 'Artist not provided';
    label.append(name, artist, genre);
    pin.append(dot, label);

    let isDragging = false;

    pin.addEventListener('pointerdown', (event) => {
        isDragging = true;
        pin.setPointerCapture(event.pointerId);
        event.preventDefault();
    });

    pin.addEventListener('pointermove', (event) => {
        if (!isDragging) return;
        const bounds = board.getBoundingClientRect();
        song.x = Math.min(96, Math.max(4, ((event.clientX - bounds.left) / bounds.width) * 100));
        song.y = Math.min(94, Math.max(6, ((event.clientY - bounds.top) / bounds.height) * 100));
        pin.style.left = `${song.x}%`;
        pin.style.top = `${song.y}%`;
    });

    pin.addEventListener('pointerup', async (event) => {
        if (!isDragging) return;
        isDragging = false;
        pin.releasePointerCapture(event.pointerId);
        try {
            await updateDoc(doc(db, 'songs', song.id), { x: song.x, y: song.y });
        } catch (error) {
            console.error('Could not save the song position:', error);
            setStatus('Could not save that position. Check your connection and Firestore rules, then try again.', 'error');
        }
    });

    pin.addEventListener('pointercancel', async () => {
        if (!isDragging) return;
        isDragging = false;
        try {
            await updateDoc(doc(db, 'songs', song.id), { x: song.x, y: song.y });
        } catch (error) {
            console.error('Could not save the song position:', error);
            setStatus('Could not save that position. Check your connection and Firestore rules, then try again.', 'error');
        }
    });

    return pin;
}

function renderSongs() {
    board.querySelectorAll('.song-pin').forEach((pin) => pin.remove());
    songs.forEach((song) => board.append(createPin(song)));
    updateCount();
    updateGenreSuggestions();
}

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    const genre = genreInput.value.trim();
    if (!name || !genre) return;
    const artist = artistInput.value.trim();
    if (!name || !artist || !genre) return;

    const index = songs.length;
    try {
        await ensureGenreColor(genre);
        await addDoc(collection(db, 'songs'), {
            name,
            artist,
            genre,
            x: 14 + (index % 5) * 17,
            y: 22 + (Math.floor(index / 5) % 4) * 17,
            createdAt: Date.now()
        });
        form.reset();
        nameInput.focus();
        setStatus('Song added to the shared board.', 'connected');
    } catch (error) {
        console.error('Could not add the song:', error);
        setStatus('Could not add the song. Check your connection and Firestore rules, then try again.', 'error');
    }
});

if (!configIsReady) {
    setStatus('Add your Firebase web app config in script.js to connect the shared board.', 'error');
} else {
    try {
        const app = initializeApp(firebaseConfig);
        db = getFirestore(app);

        onSnapshot(collection(db, 'genres'), (snapshot) => {
            genreColors = new Map(
                snapshot.docs
                    .filter((genreDoc) => typeof genreDoc.data().color === 'string')
                    .map((genreDoc) => [genreDoc.id, genreDoc.data().color])
            );
            renderSongs();
        }, (error) => {
            console.error('Could not load genre colors:', error);
            setStatus('Could not load genre colors. Check Firestore rules.', 'error');
        });

        onSnapshot(collection(db, 'songs'), (snapshot) => {
            songs = snapshot.docs.map((songDoc) => ({
                id: songDoc.id,
                ...songDoc.data()
            })).filter((song) =>
                typeof song.name === 'string'
                && typeof song.genre === 'string'
                && Number.isFinite(song.x)
                && Number.isFinite(song.y)
            );
            renderSongs();

            const uniqueGenres = new Map();
            songs.forEach((song) => uniqueGenres.set(genreKey(song.genre), song.genre));

            Promise.all([...uniqueGenres.values()].map(ensureGenreColor)).catch((error) => {
                console.error('Could not save genre colors:', error);
                setStatus('Could not set up genre colors. Check Firestore rules.', 'error');
            });

            setStatus('Connected. Everyone sees the same shared board.', 'connected');
        }, (error) => {
            console.error('Could not load the shared board:', error);
            setStatus('Could not load the board. Check Firestore setup and security rules.', 'error');
        });
    } catch (error) {
        console.error('Could not initialize Firebase:', error);
        setStatus('Firebase setup failed. Check the web app config in script.js.', 'error');
    }
}



const trailColors = [, '#ffffff', '#d379d3', '#4f57a1', '#7cc1dd'];
let lastTrailTime = 0;

document.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;

    const now = performance.now();
    if (now - lastTrailTime < 15) return;
    lastTrailTime = now;

    const spark = document.createElement('span');
    spark.className = 'cursor-spark';
    spark.textContent = '*';
    spark.style.left = `${event.clientX}px`;
    spark.style.top = `${event.clientY}px`;
    spark.style.color = trailColors[Math.floor(Math.random() * trailColors.length)];
    spark.style.fontSize = `${10 + Math.random() * 40}px`;
    document.body.append(spark);
    spark.addEventListener('animationend', () => spark.remove(), { once: true });
});

const musicToggle = document.getElementById('musicToggle');
const musicVideoId = 'MoYaiQ7HdYw';
let youtubeAudioPlayer;

window.onYouTubeIframeAPIReady = () => {
    youtubeAudioPlayer = new window.YT.Player('youtubeAudioPlayer', {
        width: '200',
        height: '200',
        videoId: musicVideoId,
        playerVars: {
            autoplay: 1,
            controls: 0,
            loop: 1,
            playlist: musicVideoId,
            playsinline: 1,
            rel: 0
        },
        events: {
            onReady: (event) => {
                musicToggle.disabled = false;
                musicToggle.textContent = 'Play music';
                event.target.playVideo();
            },
            onStateChange: (event) => {
                const isPlaying = event.data === window.YT.PlayerState.PLAYING;
                musicToggle.textContent = isPlaying ? 'Pause music' : 'Play music';
                musicToggle.setAttribute('aria-pressed', String(isPlaying));
            },
            onAutoplayBlocked: () => {
                musicToggle.textContent = 'Play music';
            },
            onError: (event) => {
                console.error('YouTube player error:', event.data);
                musicToggle.disabled = true;
                musicToggle.textContent = 'Music unavailable';
            }
        }
    });
};

musicToggle.addEventListener('click', () => {
    if (!youtubeAudioPlayer) return;

    if (youtubeAudioPlayer.getPlayerState() === window.YT.PlayerState.PLAYING) {
        youtubeAudioPlayer.pauseVideo();
    } else {
        youtubeAudioPlayer.playVideo();
    }
});

const youtubeApiScript = document.createElement('script');
youtubeApiScript.src = 'https://www.youtube.com/iframe_api';
youtubeApiScript.async = true;
youtubeApiScript.addEventListener('error', () => {
    console.error('Could not load the YouTube IFrame API.');
    musicToggle.disabled = true;
    musicToggle.textContent = 'Music unavailable';
});
document.head.append(youtubeApiScript);
