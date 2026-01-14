import React, { useEffect, useRef } from "react";
import axios from "axios";
const api_url = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

const LocationTracker = () => {
  const timerRef = useRef(null);
  const sendLocationToBackend = async () => {
    if (!navigator.geolocation) {
      console.log("Geolocation is not supported by your browser");
      return;
    }
    const getPosition = () => {
      return new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            resolve(position);
          },
          (error) => {
            reject(error);
          },
          { enableHighAccuracy: true }
        );
      });
    };
    let nextWaitTime = 120000;
    try {
      const position = await getPosition();
      const { latitude, longitude } = position.coords;

      console.log(`Sending Location: Lat ${latitude}, Lon ${longitude}`);

      const response = await axios.post(
        `${api_url}/unlock/location`,
        {
          latitude,
          longitude,
        },
        { withCredentials: true }
      );
      nextWaitTime = response.data.nextInterval || 120000;

      console.log(`Next check scheduled in: ${nextWaitTime / 1000} seconds`);
    } catch (error) {
      console.error("Error in location tracking:", error);
      nextWaitTime = 60000;
    } finally {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(sendLocationToBackend, nextWaitTime);
    }
  };

  useEffect(() => {
    sendLocationToBackend();

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);
  return null;
};

export default LocationTracker;
