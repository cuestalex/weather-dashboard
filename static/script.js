let map = null
let marker = null
let currentCity = null
let currentCountry = null
let searchTimeout = null

async function searchWeather(cityOverride = null, countryOverride = null) {
  const city = cityOverride || document.getElementById("city-input").value.trim()
  if (!city) return
  const country = countryOverride || ""

  const errorBox = document.getElementById("error")
  errorBox.classList.add("hidden")

  const url = country
    ? `/weather?city=${encodeURIComponent(city)}&country=${encodeURIComponent(country)}`
    : `/weather?city=${encodeURIComponent(city)}`

  const res = await fetch(url)
  const data = await res.json()

  if (!res.ok) {
    errorBox.textContent = data.error
    errorBox.classList.remove("hidden")
    return
  }

  currentCity = data.current.city
  currentCountry = data.current.country

  renderCurrent(data.current)
  renderHourly(data.forecast.slice(0, 8))
  renderForecast(data.forecast)
  renderMap(data.current.lat, data.current.lon, data.current)

  document.getElementById("dashboard").classList.remove("hidden")
}

function renderCurrent(c) {
  document.getElementById("city-name").textContent = `${c.city}, ${c.country}`
  document.getElementById("weather-description").textContent = c.description
  document.getElementById("temp").textContent = `${c.temp}°`
  document.getElementById("feels-like").textContent = `${c.feels_like}°C`
  document.getElementById("wind").textContent = `${c.wind} m/s`
  document.getElementById("humidity").textContent = `${c.humidity}%`
  document.getElementById("weather-icon").src = `https://openweathermap.org/img/wn/${c.icon}@2x.png`
}

function renderHourly(forecast) {
  const strip = document.getElementById("hourly-strip")
  strip.innerHTML = forecast.map(f => {
    const time = f.dt_txt.split(" ")[1].slice(0, 5)
    return `
      <div class="hour-item">
        <span class="hour-time">${time}</span>
        <img src="https://openweathermap.org/img/wn/${f.icon}.png" alt="${f.description}">
        <span class="hour-temp">${f.temp}°</span>
      </div>
    `
  }).join("")
}

function renderForecast(forecast) {
  const days = {}
  forecast.forEach(f => {
    const date = f.dt_txt.split(" ")[0]
    if (!days[date]) days[date] = f
  })

  const rows = Object.values(days).slice(0, 7)
  const container = document.getElementById("forecast-rows")
  container.innerHTML = rows.map(f => {
    const date = new Date(f.dt_txt)
    const day = date.toLocaleDateString("en-IE", { weekday: "short" })
    return `
      <div class="forecast-row">
        <span class="fday">${day}</span>
        <img src="https://openweathermap.org/img/wn/${f.icon}.png" alt="${f.description}">
        <span class="fdesc">${f.description}</span>
        <span class="ftemp">${f.temp}°</span>
      </div>
    `
  }).join("")
}

function renderMap(lat, lon, current) {
  if (!map) {
    map = L.map("map").setView([lat, lon], 10)
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors"
    }).addTo(map)
  } else {
    map.setView([lat, lon], 10)
    if (marker) map.removeLayer(marker)
  }
  marker = L.marker([lat, lon]).addTo(map)
    .bindPopup(`<b>${current.city}</b><br>${current.description}<br>${current.temp}°C`)
    .openPopup()
  setTimeout(() => map.invalidateSize(), 200)
}

async function addFavourite() {
  const res = await fetch("/favourites", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ city: currentCity, country: currentCountry })
  })
  const data = await res.json()
  if (res.ok) location.reload()
  else alert(data.error)
}

async function removeFavourite(id) {
  await fetch(`/favourites/${id}`, { method: "DELETE" })
  document.getElementById(`fav-${id}`).remove()
}

document.getElementById("city-input").addEventListener("input", () => {
  clearTimeout(searchTimeout)
  const query = document.getElementById("city-input").value.trim()
  const suggestions = document.getElementById("suggestions")
  if (query.length < 2) { suggestions.classList.add("hidden"); return }

  searchTimeout = setTimeout(async () => {
    const res = await fetch(`/search-cities?q=${encodeURIComponent(query)}`)
    const cities = await res.json()
    if (cities.length === 0) { suggestions.classList.add("hidden"); return }
    suggestions.innerHTML = cities.map(c => `
      <div class="suggestion-item" onclick="selectCity('${c.name}', '${c.country}', '${c.state}')">
        ${c.name}, ${c.country}
        ${c.state ? `<span class="state">${c.state}</span>` : ""}
      </div>
    `).join("")
    suggestions.classList.remove("hidden")
  }, 300)
})

function selectCity(name, country, state) {
  document.getElementById("city-input").value = `${name}, ${country}`
  document.getElementById("suggestions").classList.add("hidden")
  searchWeather(name, country)
}

document.addEventListener("click", e => {
  if (!e.target.closest(".search-input-wrapper")) {
    document.getElementById("suggestions").classList.add("hidden")
  }
})

document.getElementById("city-input").addEventListener("keydown", e => {
  if (e.key === "Enter") searchWeather()
})