import calculateDistance from "./distance";

function calculateRouteDistance(depot, optimizedStops) {

    if (!depot || optimizedStops.length === 0) {
        return 0;
    }

    let totalDistance = 0;
    let currentPosition = depot;

    for (const stop of optimizedStops) {

        totalDistance += calculateDistance(currentPosition, stop.position);

        currentPosition = stop.position;
    }

    totalDistance += calculateDistance(currentPosition, depot);

    return Math.round(totalDistance * 100) / 100;
}

export default calculateRouteDistance;
