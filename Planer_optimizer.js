/**
 * Optimizer logic for the Day/Week Planner.
 * Handles the "Fixed First, Flexible Fill" strategy with Travel Time awareness.
 */
class PlannerOptimizer {
    constructor() {
        this.rushHours = [[7, 9], [16, 18]];
    }

    /**
     * Main scheduling function for a specific day.
     * @returns {Object} { schedule, unscheduledTasks, warnings }
     */
    optimizeDay(tasks, mapService, settings = {}) {
        const warnings = [];
        const unscheduledTasks = [];
        const defaultLoc = settings.defaultLocation || "Dom";
        const trafficMultiplier = parseFloat(settings.trafficSensitivity) || 1.0;

        // 1. Separate fixed and flexible tasks
        const fixed = tasks.filter(t => t.type === 'fixed').sort((a, b) => (a.start || "").localeCompare(b.start || ""));
        const flexible = tasks.filter(t => t.type === 'flexible');

        // 2. Sort flexible tasks
        const priorityScore = { 'high': 3, 'medium': 2, 'low': 1 };
        flexible.sort((a, b) => {
            if (priorityScore[b.priority] !== priorityScore[a.priority]) {
                return (priorityScore[b.priority] || 0) - (priorityScore[a.priority] || 0);
            }
            return (b.duration || 0) - (a.duration || 0);
        });

        const schedule = [];
        let currentTime = "08:00";
        let lastLocation = defaultLoc;

        // 3. Process Fixed Tasks and insert Travel Times
        fixed.forEach(task => {
            const travelTime = this.getAdjustedTravelTime(lastLocation, task.location || defaultLoc, currentTime, mapService, trafficMultiplier);
            
            // Add travel segment if needed
            if (travelTime > 0) {
                schedule.push({
                    type: 'travel',
                    name: `Dojazd do: ${task.name}`,
                    duration: travelTime,
                    start: this.subtractMinutes(task.start, travelTime),
                    location: task.location
                });
            }

            schedule.push({ ...task, status: 'scheduled' });
            currentTime = this.addMinutes(task.start, task.duration || 0);
            lastLocation = task.location || defaultLoc;
        });

        // 4. Fill gaps with Flexible Tasks (including travel)
        flexible.forEach(task => {
            const gaps = this.findGaps(schedule, "08:00", "22:00");
            let placed = false;
            for (let gap of gaps) {
                const prevLoc = gap.prevTask ? (gap.prevTask.location || defaultLoc) : defaultLoc;
                const nextLoc = gap.nextTask ? (gap.nextTask.location || defaultLoc) : defaultLoc;
                
                const travelTo = this.getAdjustedTravelTime(prevLoc, task.location || defaultLoc, gap.start, mapService, trafficMultiplier);
                const travelFrom = this.getAdjustedTravelTime(task.location || defaultLoc, nextLoc, this.addMinutes(gap.start, travelTo + task.duration), mapService, trafficMultiplier);
                
                const totalNeeded = travelTo + task.duration + travelFrom;
                const gapDuration = this.diffMinutes(gap.start, gap.end);

                if (gapDuration >= totalNeeded) {
                    if (travelTo > 0) {
                        schedule.push({
                            type: 'travel',
                            name: `Dojazd do: ${task.name}`,
                            duration: travelTo,
                            start: gap.start
                        });
                    }
                    schedule.push({
                        ...task,
                        start: this.addMinutes(gap.start, travelTo),
                        status: 'scheduled'
                    });
                    placed = true;
                    break;
                }
            }

            if (!placed) {
                unscheduledTasks.push(task);
                warnings.push(`Brak miejsca dla: ${task.name} (z uwzględnieniem dojazdów)`);
            }
            schedule.sort((a, b) => (a.start || "").localeCompare(b.start || ""));
        });

        // Check for day overflow
        const lastTask = schedule[schedule.length - 1];
        if (lastTask && this.addMinutes(lastTask.start, lastTask.duration) > "22:00") {
            warnings.push("Plan kończy się po 22:00!");
        }

        return { 
            schedule: schedule.sort((a, b) => (a.start || "").localeCompare(b.start || "")),
            unscheduled: unscheduledTasks,
            warnings: warnings
        };
    }

    getAdjustedTravelTime(from, to, timeAtStart, mapService, globalTraffic) {
        if (!from || !to || from === to) return 0;
        
        // Base time from service (mocked or real)
        let baseTime = mapService ? mapService.getTravelTime(from, to) : 20; // Default 20m if no service
        
        // Traffic simulation
        const [h] = timeAtStart.split(':').map(Number);
        let multiplier = globalTraffic;
        const isRushHour = this.rushHours.some(([start, end]) => h >= start && h < end);
        if (isRushHour) multiplier *= 1.5;

        return Math.round(baseTime * multiplier);
    }

    findGaps(schedule, dayStart, dayEnd) {
        const sorted = [...schedule].filter(t => t.start).sort((a, b) => a.start.localeCompare(b.start));
        const gaps = [];
        let cursor = dayStart;

        sorted.forEach((task, index) => {
            if (task.start > cursor) {
                gaps.push({ 
                    start: cursor, 
                    end: task.start, 
                    prevTask: sorted[index-1] || null, 
                    nextTask: task 
                });
            }
            cursor = this.addMinutes(task.start, task.duration || 0);
        });

        if (cursor < dayEnd) {
            gaps.push({ 
                start: cursor, 
                end: dayEnd, 
                prevTask: sorted[sorted.length - 1] || null, 
                nextTask: null 
            });
        }
        return gaps;
    }

    calculateProductivityScore(tasks) {
        const realTasks = tasks.filter(t => t.type !== 'travel');
        if (realTasks.length === 0) return 0;
        const priorityWeights = { 'high': 3, 'medium': 2, 'low': 1 };
        let total = 0, done = 0;
        realTasks.forEach(t => {
            const w = priorityWeights[t.priority] || 1;
            total += w;
            if (t.completed) done += w;
        });
        return Math.round((done / total) * 100);
    }

    shouldOccurOn(pattern, targetDate) {
        const start = new Date(pattern.startDate || pattern.date);
        start.setHours(0,0,0,0);
        targetDate.setHours(0,0,0,0);
        if (targetDate < start) return false;
        const diffDays = Math.ceil(Math.abs(targetDate - start) / (1000 * 60 * 60 * 24));
        switch (pattern.type) {
            case 'daily': return true;
            case 'weekly': return targetDate.getDay() === start.getDay();
            case 'custom': return diffDays % (parseInt(pattern.interval) || 1) === 0;
            case 'monthly': return targetDate.getDate() === (parseInt(pattern.dayOfMonth) || start.getDate());
            default: return false;
        }
    }

    addMinutes(timeStr, mins) {
        const [h, m] = timeStr.split(':').map(Number);
        const d = new Date(); d.setHours(h, m + mins);
        return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }

    subtractMinutes(timeStr, mins) {
        return this.addMinutes(timeStr, -mins);
    }

    diffMinutes(s, e) {
        const [h1, m1] = s.split(':').map(Number);
        const [h2, m2] = e.split(':').map(Number);
        return (h2 * 60 + m2) - (h1 * 60 + m1);
    }
}
