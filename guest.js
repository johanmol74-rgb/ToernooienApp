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
const dateLabel = value => value
  ? new Date(`${value}T12:00:00`).toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" })
  : "Toernooidatum volgt";

const scoreText = game => game.homeScore === null || game.awayScore === null
  ? "Nog niet gespeeld"
  : `${game.homeScore} – ${game.awayScore}`;

const gamesByStartTime = games =>
  [...games].sort((left, right) => new Date(left.startsAt) - new Date(right.startsAt));

function matchCard(game) {
  return `<article class="match">
    <div class="match-top"><span>${dateTime(game.startsAt)} · Ronde ${game.round}${game.stage === "Finale" ? " · Finale" : ""}</span><span>${escapeHtml(game.court || "Veld volgt")}</span></div>
    <div class="match-teams"><span>${escapeHtml(game.homeTeam)} – ${escapeHtml(game.awayTeam)}</span><span class="match-score">${scoreText(game)}</span></div>
  </article>`;
}

const standingsIdentityColumns = '<col class="standings-rank"><col class="standings-team">';

function penaltyStandingsTable(rows, highlightedTeamIds) {
  if (!Array.isArray(rows)) {
    return '<p class="empty">Strafworpenstand niet beschikbaar. Publiceer het toernooi opnieuw.</p>';
  }
  return `<div class="table-wrap"><table class="standings-table penalty-standings">
    <colgroup>${standingsIdentityColumns}<col class="penalty-recorded"><col class="penalty-total"></colgroup>
    <thead><tr><th>#</th><th>Team</th><th>Ingevoerd</th><th>Totaal</th></tr></thead>
    <tbody>${rows.map(row => `<tr${highlightedTeamIds?.has(row.teamId) ? ' class="team-highlight"' : ""}>
      <td>${row.rank}</td><td>${escapeHtml(row.team)}</td><td>${row.recorded}</td><td><strong>${row.scored}</strong></td>
    </tr>`).join("") || '<tr><td colspan="4">Nog geen strafworpenstand beschikbaar.</td></tr>'}</tbody>
  </table></div>`;
}

function renderDashboard(data) {
  const selectedTournament = data.tournaments.find(tournament => tournament.id === data.activeTournamentId);
  if (!selectedTournament) {
    content.innerHTML = '<section class="panel empty">Er is geen actief toernooi gepubliceerd.</section>';
    return;
  }

  const qrCode = document.querySelector(".app-qr");
  if (!qrCode) throw new Error("De QR-code voor de telefoon-app ontbreekt.");
  let divisionIndex = 0;

  function arrangeMatches() {
    const columns = content.querySelector(".dashboard-match-columns");
    if (!columns) return;
    const [left, right] = columns.children;
    left.append(...right.children);
    if (window.innerWidth <= 800) return;

    const sidebar = content.querySelector(".dashboard-sidebar");
    const panel = content.querySelector(".dashboard-matches");
    // Meet de zijbalk zonder dat de wedstrijdlijst hem uitrekt.
    sidebar.style.alignSelf = "start";
    const style = window.getComputedStyle(panel);
    const zoom = Number(document.body.style.zoom) || 1;
    const bottom = sidebar.getBoundingClientRect().bottom
      - (parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth)) * zoom;
    const availableHeight = bottom - left.getBoundingClientRect().top;
    const cards = [...left.children];
    const overflowIndex = cards.findIndex(card => card.getBoundingClientRect().bottom > bottom);
    const split = overflowIndex < 0 ? cards.length : Math.max(1, overflowIndex);
    right.append(...cards.slice(split));

    while (right.firstElementChild) {
      const card = right.firstElementChild;
      const limit = Math.max(availableHeight, right.getBoundingClientRect().height);
      left.append(card);
      if (left.getBoundingClientRect().height > limit) {
        right.prepend(card);
        break;
      }
    }
    sidebar.style.alignSelf = "";
  }

  function fitDashboard() {
    document.body.style.zoom = "";
    if (window.innerWidth < 1600 || window.innerHeight < 900) return;
    const fits = () => document.documentElement.scrollHeight <= window.innerHeight
      && document.documentElement.scrollWidth <= window.innerWidth;
    if (fits()) return;

    let lower = 0;
    let upper = 1;
    for (let attempt = 0; attempt < 12; attempt++) {
      const zoom = (lower + upper) / 2;
      document.body.style.zoom = String(zoom);
      if (fits()) lower = zoom;
      else upper = zoom;
    }
    let zoom = (lower || upper) * .98;
    document.body.style.zoom = String(zoom);
    while (!fits() && zoom > .001) {
      zoom *= .9;
      document.body.style.zoom = String(zoom);
    }
  }

  function layoutDashboard() {
    arrangeMatches();
    fitDashboard();
    if (document.body.style.zoom) {
      arrangeMatches();
      fitDashboard();
    }
  }

  function showDivision() {
    document.body.style.zoom = "";
    const divisions = selectedTournament.divisions;
    if (!divisions.length) {
      content.innerHTML = `<section class="panel empty"><h1>${escapeHtml(selectedTournament.name)}</h1>Er zijn nog geen poules gepubliceerd.</section>`;
      fitDashboard();
      return;
    }

    divisionIndex = (divisionIndex + divisions.length) % divisions.length;
    const division = divisions[divisionIndex];
    const games = gamesByStartTime(division.games);
    const standings = division.standings.map((row, index) => `<tr>
      <td>${index + 1}</td><td>${escapeHtml(row.team)}</td><td>${row.played}</td>
      <td>${row.wins}</td><td>${row.draws}</td><td>${row.losses}</td>
      <td>${row.goalDifference}</td><td><strong>${row.points}</strong></td>
    </tr>`).join("");
    content.innerHTML = `<div class="presentation-title">
      <div><p>${escapeHtml(selectedTournament.name)} · ${escapeHtml(dateLabel(selectedTournament.eventDate))}</p><h1>${escapeHtml(division.name)}</h1></div>
      <p>Poule ${divisionIndex + 1} van ${divisions.length}</p>
    </div>
    <div class="dashboard-columns">
      <section class="panel dashboard-matches"><h2>Programma en uitslagen</h2>
        ${games.length ? `<div class="dashboard-match-columns">
          <div class="match-list">${games.map(matchCard).join("")}</div>
          <div class="match-list"></div>
        </div>` : '<p class="empty">Er zijn nog geen wedstrijden gepubliceerd.</p>'}
      </section>
      <div class="dashboard-sidebar">
        <section class="panel"><h2>Stand</h2><div class="table-wrap"><table class="standings-table">
          <colgroup>${standingsIdentityColumns}<col span="6"></colgroup>
          <thead><tr><th>#</th><th>Team</th><th>G</th><th>W</th><th>G</th><th>V</th><th>Saldo</th><th>Pnt</th></tr></thead>
          <tbody>${standings || '<tr><td colspan="8">Nog geen teams in deze poule.</td></tr>'}</tbody>
        </table></div>
        <h3>Strafworpenstand</h3>
        ${penaltyStandingsTable(division.penaltyStandings)}</section>
      </div>
    </div>`;
    content.querySelector(".dashboard-sidebar").append(qrCode);
    layoutDashboard();
  }

  showDivision();
  window.addEventListener("resize", () => {
    document.body.style.zoom = "";
    layoutDashboard();
  });
  window.setInterval(() => {
    if (selectedTournament.divisions.length < 2) return;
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

  let selectedTeamId = "";
  let favoriteIds = new Set();
  let activeTab = "schedule";
  content.innerHTML = `<div class="team-app">
    <section class="team-app-heading">
      <p class="eyebrow">Toernooi</p>
      <h1>${escapeHtml(selectedTournament.name)}</h1>
      <p>${escapeHtml(dateLabel(selectedTournament.eventDate))}</p>
    </section>
    <section class="team-picker panel">
      <label for="selected-team">Mijn team</label>
      <div class="team-picker-row">
        <select id="selected-team"></select>
        <button id="toggle-team-favorite" class="favorite-toggle" type="button" aria-pressed="false">☆ Volg team</button>
      </div>
      <div id="favorite-teams" class="favorite-teams"></div>
    </section>
    <nav class="team-tabs" role="tablist" aria-label="Toernooi-informatie">
      <button id="tab-schedule" type="button" role="tab" data-tab="schedule" aria-selected="true">Programma</button>
      <button id="tab-standings" type="button" role="tab" data-tab="standings" aria-selected="false">Stand</button>
      <button id="tab-info" type="button" role="tab" data-tab="info" aria-selected="false">Info</button>
    </nav>
    <section id="team-tab-panel" class="team-tab-panel" role="tabpanel"></section>
  </div>`;

  function allTeams() {
    return selectedTournament.divisions.flatMap(division => division.teams);
  }

  function persistPreferences() {
    preferences[selectedTournament.id] = { selectedTeamId, favoriteIds: [...favoriteIds] };
    try {
      localStorage.setItem("toernooien-team-app", JSON.stringify(preferences));
    } catch {
      footer.textContent = "Favorieten worden alleen bewaard zolang deze pagina open is.";
    }
  }

  function updateTeamPicker() {
    const teams = allTeams();
    const saved = preferences[selectedTournament.id] || {};
    selectedTeamId = teams.some(team => team.id === selectedTeamId)
      ? selectedTeamId
      : teams.some(team => team.id === saved.selectedTeamId)
        ? saved.selectedTeamId
        : teams[0]?.id || "";
    favoriteIds = new Set([...favoriteIds, ...(saved.favoriteIds || [])].filter(id => teams.some(team => team.id === id)));
    const selectedTeam = teams.find(team => team.id === selectedTeamId);
    document.querySelector("#selected-team").innerHTML = teams.map(team =>
      `<option value="${escapeHtml(team.id)}">${escapeHtml(team.name)} · ${escapeHtml(team.division)}</option>`
    ).join("");
    document.querySelector("#selected-team").value = selectedTeamId;
    const favoriteTeams = teams.filter(team => favoriteIds.has(team.id));
    document.querySelector("#favorite-teams").innerHTML = favoriteTeams.map(team => `
      <span class="favorite-chip">
        <button type="button" class="favorite-team-select" data-team-id="${team.id}">★ ${escapeHtml(team.name)}</button>
        <button type="button" class="favorite-team-remove" data-team-id="${team.id}" aria-label="Verwijder ${escapeHtml(team.name)} uit favorieten">×</button>
      </span>`).join("") || '<span class="favorite-hint">Tik op “Volg team” om teams hier te bewaren.</span>';
    const favoriteButton = document.querySelector("#toggle-team-favorite");
    const isFavorite = selectedTeamId && favoriteIds.has(selectedTeamId);
    favoriteButton.setAttribute("aria-pressed", String(Boolean(isFavorite)));
    favoriteButton.classList.toggle("is-favorite", Boolean(isFavorite));
    favoriteButton.textContent = isFavorite ? "★ Gevolgd" : "☆ Volg team";
    favoriteButton.disabled = !selectedTeam;
    updateActiveTab();
  }

  function renderSchedulePanel(shownIds) {
    const matchGames = gamesByStartTime(selectedTournament.divisions
      .flatMap(division => division.games)
      .filter(game => shownIds.has(game.homeTeamId) || shownIds.has(game.awayTeamId)));
    return `<section class="content-card">
      <h2>Programma en uitslagen</h2>
      <div class="match-list">${matchGames.length ? matchGames.map(matchCard).join("") : '<p class="empty">Voor deze teams zijn nog geen wedstrijden gepubliceerd.</p>'}</div>
    </section>`;
  }

  function renderStandingsPanel(shownIds) {
    const divisions = selectedTournament.divisions.filter(division =>
      division.teams.some(team => shownIds.has(team.id)));
    return divisions.map(division => `<section class="content-card">
      <h2>${escapeHtml(division.name)}</h2>
      <h3>Wedstrijdstand</h3>
      <div class="table-wrap"><table class="standings-table">
        <colgroup>${standingsIdentityColumns}<col span="3"></colgroup>
        <thead><tr><th>#</th><th>Team</th><th>G</th><th>Saldo</th><th>Pnt</th></tr></thead>
        <tbody>${division.standings.map((row, index) => `<tr class="${shownIds.has(row.teamId) ? "team-highlight" : ""}">
          <td>${index + 1}</td><td>${escapeHtml(row.team)}</td><td>${row.played}</td>
          <td>${row.goalDifference}</td><td><strong>${row.points}</strong></td>
        </tr>`).join("") || '<tr><td colspan="5">Nog geen standen beschikbaar.</td></tr>'}</tbody>
      </table></div>
      <h3>Strafworpenstand</h3>
      ${penaltyStandingsTable(division.penaltyStandings, shownIds)}
    </section>`).join("") || '<section class="content-card empty">Selecteer een team om de poulestand te bekijken.</section>';
  }

  function renderInfoPanel() {
    const selectedTeam = allTeams().find(team => team.id === selectedTeamId);
    return `<section class="content-card">
      <h2>Toernooiboekje</h2>
      ${selectedTournament.bookletUrl
        ? `<a class="booklet-link" href="${escapeHtml(selectedTournament.bookletUrl)}" target="_blank" rel="noopener">Open toernooiboekje</a>`
        : '<p class="empty">Het toernooiboekje is nog niet beschikbaar. Publiceer de site opnieuw.</p>'}
    </section>
    <section class="content-card">
      <h2>Toernooiregels</h2>
      <ul class="rules-list">${selectedTournament.rules.map(rule => `<li>${escapeHtml(rule)}</li>`).join("")}</ul>
    </section>
    ${selectedTeam ? `<section class="content-card">
      <h2>Mijn team</h2>
      <dl class="team-details">
        <div><dt>Team</dt><dd>${escapeHtml(selectedTeam.name)}</dd></div>
        <div><dt>Poule</dt><dd>${escapeHtml(selectedTeam.division)}</dd></div>
        <div><dt>Groep</dt><dd>${escapeHtml(selectedTeam.groupName || "–")}</dd></div>
        <div><dt>Veldtype</dt><dd>${escapeHtml(selectedTeam.fieldType)}</dd></div>
      </dl>
    </section>` : ""}`;
  }

  function updateActiveTab() {
    const shownIds = new Set([...favoriteIds, ...(selectedTeamId ? [selectedTeamId] : [])]);
    document.querySelectorAll(".team-tabs [role=tab]").forEach(button => {
      const selected = button.dataset.tab === activeTab;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    const panel = document.querySelector("#team-tab-panel");
    panel.setAttribute("aria-labelledby", `tab-${activeTab}`);
    if (activeTab === "schedule") panel.innerHTML = renderSchedulePanel(shownIds);
    if (activeTab === "standings") panel.innerHTML = renderStandingsPanel(shownIds);
    if (activeTab === "info") panel.innerHTML = renderInfoPanel();
  }

  content.addEventListener("change", event => {
    if (event.target.id !== "selected-team") return;
    selectedTeamId = event.target.value;
    persistPreferences();
    updateTeamPicker();
  });
  content.addEventListener("click", event => {
    const tab = event.target.closest("[data-tab]");
    if (tab) {
      activeTab = tab.dataset.tab;
      updateActiveTab();
      return;
    }
    const favoriteTeam = event.target.closest(".favorite-team-select");
    const removeFavorite = event.target.closest(".favorite-team-remove");
    const favoriteButton = event.target.closest("#toggle-team-favorite");
    if (favoriteTeam) selectedTeamId = favoriteTeam.dataset.teamId;
    if (favoriteButton) {
      if (favoriteIds.has(selectedTeamId)) favoriteIds.delete(selectedTeamId);
      else if (selectedTeamId) favoriteIds.add(selectedTeamId);
    }
    if (removeFavorite) favoriteIds.delete(removeFavorite.dataset.teamId);
    if (favoriteTeam || removeFavorite || favoriteButton) {
      persistPreferences();
      updateTeamPicker();
    }
  });

  updateTeamPicker();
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
