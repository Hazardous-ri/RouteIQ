export async function searchAddress(query) {
    if (!query || query.trim().length < 3) {
        return [];
    }

    try {

        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5`;

        const response = await fetch(url, {
            headers: {
                "Accept-Language": "en"
            }
        });

        if (!response.ok) {
            throw new Error(`Geocoding error: ${response.status}`);
        }

        const data = await response.json();

        return data.map(item => ({
            id: item.place_id,
            displayName: item.display_name,
            shortName: item.name || item.display_name.split(",")[0],
            lat: parseFloat(item.lat),
            lng: parseFloat(item.lon)
        }));

    } catch (error) {
        console.error("Error searching address:", error);
        return [];
    }
}
