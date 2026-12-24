const content = document.querySelector("#guest-content");
const footer = document.querySelector("#guest-footer");
const view = document.body.dataset.view;
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);

const dateTime = value => new Date(value).toLocaleTimeString("nl-NL", {
  hour: "2-digit",
  minute: "2-digit"
});

const scoreText = game => game.homeScore === null || game.awayScore === null
  ? "Nog niet gespeeld"
  : `${game.homeScore} – ${game.awayScore}`;

function matchCard(game) {
  return `<article class="match">
    <div class="match-top"><span>${dateTime(game.startsAt)} · Ronde ${game.round}${game.stage === "Finale" ? " · Finale" : ""}</span><span>${escapeHtml(game.court || "Veld volgt")}</span></div>
    <div class="match-teams"><span>${escapeHtml(game.homeTeam)} – ${escapeHtml(game.awayTeam)}</span><span class="match-score">${scoreText(game)}</span></div>
  </article>`;
}

function renderDashboard(data) {
  if (!data.tournaments.length) {
    content.innerHTML = '<section class="panel empty">Er zijn nog geen toernooien gepubliceerd.</section>';
    return;
  }

  content.innerHTML = `<div class="toolbar">
    <label>Toernooi<select id="dashboard-tournament"></select></label>
    <button class="button-secondary" id="previous-pool" type="button" aria-label="Vorige poule">← Vorige poule</button>
    <button class="button-secondary" id="next-pool" type="button" aria-label="Volgende poule">Volgende poule →</button>
    <button class="button" id="toggle-rotation" type="button">Pauzeer presentatie</button>
  </div>
  <section id="presentation"></section>`;

  const tournamentSelect = document.querySelector("#dashboard-tournament");
  const presentation = document.querySelector("#presentation");
  let selectedTournament = data.tournaments[0];
  let divisionIndex = 0;
  let rotating = true;
  tournamentSelect.innerHTML = data.tournaments.map(tournament =>
    `<option value="${escapeHtml(tournament.id)}">${escapeHtml(tournament.name)}</option>`
  ).join("");

  function showDivision() {
    selectedTournament = data.tournaments.find(tournament => tournament.id === tournamentSelect.value) || data.tournaments[0];
    const divisions = selectedTournament.divisions;
    if (!divisions.length) {
      presentation.innerHTML = `<section class="panel empty"><h1>${escapeHtml(selectedTournament.name)}</h1>Er zijn nog geen poules gepubliceerd.</section>`;
      return;
    }

    divisionIndex = (divisionIndex + divisions.length) % divisions.length;
    const division = divisions[divisionIndex];
    const completed = division.games.filter(game => game.homeScore !== null && game.awayScore !== null);
    const upcoming = division.games.filter(game => game.homeScore === null || game.awayScore === null);
    const standings = division.standings.map((row, index) => `<tr>
      <td>${index + 1}</td><td>${escapeHtml(row.team)}</td><td>${row.played}</td>
      <td>${row.wins}</td><td>${row.draws}</td><td>${row.losses}</td>
      <td>${row.goalDifference}</td><td><strong>${row.points}</strong></td>
    </tr>`).join("");
    presentation.innerHTML = `<div class="presentation-title">
      <div><p>${escapeHtml(selectedTournament.name)}${selectedTournament.eventDate ? ` · ${escapeHtml(selectedTournament.eventDate)}` : ""}</p><h1>${escapeHtml(division.name)}</h1></div>
      <p>Poule ${divisionIndex + 1} van ${divisions.length}</p>
    </div>
    <div class="dashboard-columns">
      <section class="panel"><h2>Programma</h2><div class="match-list">
        ${upcoming.length ? upcoming.map(matchCard).join("") : '<p class="empty">Alle wedstrijden zijn gespeeld.</p>'}
      </div><h3>Laatste uitslagen</h3><div class="match-list">
        ${completed.length ? completed.slice().reverse().slice(0, 5).map(matchCard).join("") : '<p class="empty">Er zijn nog geen uitslagen.</p>'}
      </div></section>
      <section class="panel"><h2>Stand</h2><div class="table-wrap"><table>
        <thead><tr><th>#</th><th>Team</th><th>G</th><th>W</th><th>G</th><th>V</th><th>Saldo</th><th>Pnt</th></tr></thead>
        <tbody>${standings || '<tr><td colspan="8">Nog geen teams in deze poule.</td></tr>'}</tbody>
      </table></div></section>
    </div>`;
  }

  tournamentSelect.addEventListener("change", () => {
    divisionIndex = 0;
    showDivision();
  });
  document.querySelector("#previous-pool").addEventListener("click", () => {
    divisionIndex--;
    showDivision();
  });
  document.querySelector("#next-pool").addEventListener("click", () => {
    divisionIndex++;
    showDivision();
  });
  document.querySelector("#toggle-rotation").addEventListener("click", event => {
    rotating = !rotating;
    event.currentTarget.textContent = rotating ? "Pauzeer presentatie" : "Hervat presentatie";
  });
  showDivision();
  window.setInterval(() => {
    if (!rotating || selectedTournament.divisions.length < 2) return;
    divisionIndex++;
    showDivision();
  }, 20000);
}

function renderTeamApp(data) {
  const selectedTournament = data.tournaments.find(tournament => tournament.id === data.activeTournamentId);
  if (!selectedTournament) {
    content.innerHTML = '<section class="panel empty">Er is geen actief toernooi gepubliceerd.</section>';
    return;
  }

  let preferences = {};
  try {
    preferences = JSON.parse(localStorage.getItem("toernooien-team-app") || "{}");
  } catch {
    footer.textContent = "Favorieten konden niet worden geladen. De browseropslag is niet beschikbaar.";
  }

  content.innerHTML = `<section class="panel">
    <h1>${escapeHtml(selectedTournament.name)}</h1>
    <p>${selectedTournament.eventDate ? escapeHtml(selectedTournament.eventDate) : "Toernooidatum volgt"}</p>
    <div class="team-controls">
      <label>Geselecteerd team<select id="selected-team"></select></label>
      <div><strong>Favoriete teams</strong><div id="team-favorites" class="favorites"></div></div>
    </div>
  </section>
  <div id="team-results" class="team-app-grid"></div>
  <section class="panel"><h2>Toernooiregels en informatie</h2><ul id="tournament-rules"></ul></section>`;

  const selectedTeamSelect = document.querySelector("#selected-team");
  const favorites = document.querySelector("#team-favorites");
  const results = document.querySelector("#team-results");
  document.querySelector("#tournament-rules").innerHTML = selectedTournament.rules
    .map(rule => `<li>${escapeHtml(rule)}</li>`).join("");

  function allTeams() {
    return selectedTournament.divisions.flatMap(division => division.teams);
  }

  function renderSelection() {
    const teams = allTeams();
    const saved = preferences[selectedTournament.id] || {};
    const selectedTeamId = teams.some(team => team.id === saved.selectedTeamId)
      ? saved.selectedTeamId
      : teams[0]?.id || "";
    const favoriteIds = new Set((saved.favoriteIds || []).filter(id => teams.some(team => team.id === id)));
    selectedTeamSelect.innerHTML = teams.map(team =>
      `<option value="${escapeHtml(team.id)}">${escapeHtml(team.name)} · ${escapeHtml(team.division)}</option>`
    ).join("");
    selectedTeamSelect.value = selectedTeamId;
    favorites.innerHTML = teams.map(team => `<label class="favorite">
      <input type="checkbox" value="${escapeHtml(team.id)}" ${favoriteIds.has(team.id) ? "checked" : ""}>
      <span>${escapeHtml(team.name)}</span>
    </label>`).join("") || '<span class="empty">Er zijn nog geen teams.</span>';
    renderTeamInfo(selectedTeamId, favoriteIds);
  }

  function savePreferences(selectedTeamId, favoriteIds) {
    preferences[selectedTournament.id] = { selectedTeamId, favoriteIds: [...favoriteIds] };
    try {
      localStorage.setItem("toernooien-team-app", JSON.stringify(preferences));
    } catch {
      footer.textContent = "Favorieten worden alleen bewaard zolang deze pagina open is.";
    }
  }

  function renderTeamInfo(selectedTeamId, favoriteIds) {
    const teams = allTeams();
    const shownIds = new Set([...favoriteIds, ...(selectedTeamId ? [selectedTeamId] : [])]);
    const matchGames = selectedTournament.divisions
      .flatMap(division => division.games)
      .filter(game => shownIds.has(game.homeTeamId) || shownIds.has(game.awayTeamId))
      .sort((left, right) => new Date(left.startsAt) - new Date(right.startsAt));
    const teamStandings = selectedTournament.divisions.flatMap(division =>
      division.standings.map((row, index) => ({
        ...row,
        division: division.name,
        rank: index + 1,
        teamId: row.teamId
      })).filter(row => shownIds.has(row.teamId))
    );
    const labels = teams.filter(team => shownIds.has(team.id)).map(team => escapeHtml(team.name));
    results.innerHTML = `<p class="empty">We tonen wedstrijden en standen voor: ${labels.join(", ") || "selecteer een team"}.</p>
      <section class="panel"><h2>Programma en uitslagen</h2><div class="match-list">
        ${matchGames.length ? matchGames.map(matchCard).join("") : '<p class="empty">Voor deze teams zijn nog geen wedstrijden gepubliceerd.</p>'}
      </div></section>
      <section class="panel"><h2>Stand</h2><div class="table-wrap"><table>
        <thead><tr><th>Poule</th><th>#</th><th>Team</th><th>G</th><th>Saldo</th><th>Pnt</th></tr></thead>
        <tbody>${teamStandings.map(row => `<tr class="${row.teamId === selectedTeamId ? "team-highlight" : ""}">
          <td>${escapeHtml(row.division)}</td><td>${row.rank}</td><td>${escapeHtml(row.team)}</td>
          <td>${row.played}</td><td>${row.goalDifference}</td><td><strong>${row.points}</strong></td>
        </tr>`).join("") || '<tr><td colspan="6">Nog geen standen beschikbaar.</td></tr>'}</tbody>
      </table></div></section>`;
  }

  selectedTeamSelect.addEventListener("change", () => {
    const favoriteIds = new Set([...favorites.querySelectorAll("input:checked")].map(input => input.value));
    savePreferences(selectedTeamSelect.value, favoriteIds);
    renderTeamInfo(selectedTeamSelect.value, favoriteIds);
  });
  favorites.addEventListener("change", () => {
    const favoriteIds = new Set([...favorites.querySelectorAll("input:checked")].map(input => input.value));
    savePreferences(selectedTeamSelect.value, favoriteIds);
    renderTeamInfo(selectedTeamSelect.value, favoriteIds);
  });
  renderSelection();
}

fetch("data.json", { cache: "no-store" })
  .then(response => {
    if (!response.ok) throw new Error(`Toernooi-informatie laden mislukt (${response.status}).`);
    return response.json();
  })
  .then(data => {
    footer.textContent = `Gegevens gepubliceerd op ${new Date(data.generatedAt).toLocaleString("nl-NL")}.`;
    if (view === "dashboard") renderDashboard(data);
    else renderTeamApp(data);
  })
  .catch(error => {
    content.innerHTML = `<section class="panel empty" role="alert">${escapeHtml(error.message)}</section>`;
  });
