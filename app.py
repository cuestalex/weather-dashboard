import os
import requests
from flask import Flask, jsonify, render_template, request
from models import db, FavouriteCity
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)

db_url = os.environ.get("DATABASE_URL", "sqlite:///database.db")
if db_url.startswith("postgres://"):
    db_url = db_url.replace("postgres://", "postgresql://", 1)

app.config["SQLALCHEMY_DATABASE_URI"] = db_url
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

db.init_app(app)

with app.app_context():
    db.create_all()

API_KEY = os.environ.get("OPENWEATHER_API_KEY")
BASE_URL = "https://api.openweathermap.org/data/2.5"


@app.route("/")
def index():
    favourites = FavouriteCity.query.order_by(FavouriteCity.added_at.desc()).all()
    return render_template("index.html", favourites=favourites)


@app.route("/weather")
def get_weather():
    city = request.args.get("city")
    country = request.args.get("country")
    if not city:
        return jsonify({"error": "City is required"}), 400

    query = f"{city},{country}" if country else city

    current = requests.get(f"{BASE_URL}/weather", params={
        "q": query, "appid": API_KEY, "units": "metric"
    }).json()
    
    if current.get("cod") != 200:
        return jsonify({"error": "City not found"}), 404

    forecast = requests.get(f"{BASE_URL}/forecast", params={
        "q": query, "appid": API_KEY, "units": "metric"
    }).json()

    return jsonify({
        "current": {
            "city": current["name"],
            "country": current["sys"]["country"],
            "temp": round(current["main"]["temp"]),
            "feels_like": round(current["main"]["feels_like"]),
            "humidity": current["main"]["humidity"],
            "wind": round(current["wind"]["speed"]),
            "description": current["weather"][0]["description"].title(),
            "icon": current["weather"][0]["icon"],
            "lat": current["coord"]["lat"],
            "lon": current["coord"]["lon"],
        },
        "forecast": [
            {
                "dt_txt": item["dt_txt"],
                "temp": round(item["main"]["temp"]),
                "description": item["weather"][0]["description"].title(),
                "icon": item["weather"][0]["icon"],
            }
            for item in forecast["list"]
        ]
    })


@app.route("/favourites", methods=["POST"])
def add_favourite():
    data = request.get_json()
    city = data.get("city")
    country = data.get("country")

    if not city or not country:
        return jsonify({"error": "City and country are required"}), 400

    existing = FavouriteCity.query.filter_by(name=city, country=country).first()
    if existing:
        return jsonify({"error": "City already in favourites"}), 409

    fav = FavouriteCity(name=city, country=country)
    db.session.add(fav)
    db.session.commit()
    return jsonify({"message": "Added to favourites"}), 201


@app.route("/favourites/<int:id>", methods=["DELETE"])
def remove_favourite(id):
    fav = FavouriteCity.query.get_or_404(id)
    db.session.delete(fav)
    db.session.commit()
    return jsonify({"message": "Removed from favourites"}), 200

@app.route("/search-cities")
def search_cities():
    query = request.args.get("q")
    if not query:
        return jsonify([])

    res = requests.get("https://api.openweathermap.org/geo/1.0/direct", params={
        "q": query, "limit": 5, "appid": API_KEY
    }).json()

    return jsonify([
        {
            "name": city["name"],
            "country": city["country"],
            "state": city.get("state", ""),
            "lat": city["lat"],
            "lon": city["lon"]
        }
        for city in res
    ])

if __name__ == "__main__":
    app.run(debug=False)