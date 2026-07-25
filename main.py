from pathlib import Path
from typing import Literal
import joblib
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field
from fastapi.middleware.cors import CORSMiddleware

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / 'Mental_Health_Model.pkl'

model = joblib.load(MODEL_PATH)
top_countries = ['Other', 'India', 'USA', 'Canada', 'Australia', 'UK',  'Germany', 'Turkey', 'Mexico', 'France']
FEATURE_COLUMNS = [
    'Study_Hours',
    'Age',
    'Avg_Daily_Usage_Hours',
    'Daily_Unlocks',
    'Physical_Activity_Hours',
    'Sleep_Hours_Per_Night',
    'Stress_Level',
    'Gender',
    'Country',
    'Academic_Level',
    'Most_Used_Platform',
    'Purpose_Of_Use',
    'Grouped_country',
]

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
#A first Pydantic Model

class StudentData(BaseModel):
    age                     : int = Field(..., gt=0, le=100)
    gender                  : str
    country                 : str
    acedemic_level          : str
    most_used_platform      : str
    purpose_of_use          : str
    avg_daily_usage_hours   : float = Field(..., gt=0, le=24)
    daily_unlocks           : int = Field(..., gt=0)
    study_hours             : float = Field(..., gt=0, le=24)
    physical_activity_hours : float = Field(..., gt=0, le=24)
    sleep_hours_per_night   : float = Field(..., gt=0, le=24)
    stress_level            : Literal['Low', 'Medium', 'High','Very High']


# Describe What we send back
class PredictionResponse(BaseModel):
    predicted_mental_health_score: float


@app.get("/")
def greet():
    return "Hello! Welcome to the Mental Health Prediction API."


@app.post("/predict",response_model=PredictionResponse)
def predict(data: StudentData):
    country_group = data.country if data.country in top_countries else 'Other'
    platform = data.most_used_platform.strip()

    input_row = pd.DataFrame([{
        'Study_Hours': data.study_hours,
        'Age': data.age,
        'Avg_Daily_Usage_Hours': data.avg_daily_usage_hours,
        'Daily_Unlocks': data.daily_unlocks,
        'Physical_Activity_Hours': data.physical_activity_hours,
        'Sleep_Hours_Per_Night': data.sleep_hours_per_night,
        'Stress_Level': data.stress_level,
        'Gender': data.gender,
        'Country': data.country,
        'Academic_Level': data.acedemic_level,
        'Most_Used_Platform': platform,
        'Purpose_Of_Use': data.purpose_of_use,
        'Grouped_country': country_group,
    }], columns=FEATURE_COLUMNS)

    prediction = model.predict(input_row)[0]
    return PredictionResponse(predicted_mental_health_score=round(float(prediction), 2))