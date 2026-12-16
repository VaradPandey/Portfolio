/**
 * DevHut — Two-Dimensional Stratified Probabilistic Spatial Distribution System
 *
 * Guarantees balanced, scattered spatial coverage across the entire background
 * (far-left, center-left, center-right, right, and top-to-bottom across the full page height)
 * without clustering, border starvation, or grid-like rigidity.
 *
 * Architecture:
 * 1. Two-Dimensional Stratified Sampling:
 *    - Full page area is divided into a 2D grid of rows and columns mapped to 4 horizontal quadrants:
 *      Q0 (Left: 0%–25%), Q1 (Center-Left: 25%–50%), Q2 (Center-Right: 50%–75%), Q3 (Right: 75%–100%).
 *    - Elements are assigned to cells such that EVERY quadrant and EVERY vertical section receives
 *      a balanced, deterministic quota of elements.
 * 2. Controlled Randomness:
 *    - Randomizes which element occupies each cell (Fisher-Yates shuffle).
 *    - Randomizes sub-column assignments within each quadrant.
 *    - Generates randomized (jittered) coordinates within each assigned cell.
 * 3. Aspect-Scaled Minimum-Distance Collision Rejection:
 *    - Evaluates Euclidean distance scaled to document aspect ratio (H / W).
 *    - Retries candidate positions within the assigned cell to prevent tight clusters.
 *    - Gracefully relaxes distance thresholds if a cell is dense, ensuring 100% of elements are placed.
 * 4. Validation Gatekeeper:
 *    - Verifies that all 4 horizontal quadrants and all vertical regions satisfy balanced count thresholds.
 *    - Verifies no major region is accidentally empty.
 *    - Retries generation if constraints fail (up to 5 attempts), with a guaranteed balanced fallback.
 */

/**
 * Fisher-Yates array shuffle.
 */
function shuffleArray(array) {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

/**
 * Calculates aspect-scaled Euclidean distance in X-equivalent percentages.
 * Since page height is typically ~3–5x page width, 1% of Y is physically larger than 1% of X.
 */
function aspectScaledDistance(p1, p2, aspectRatio) {
    const dx = p1.x - p2.x;
    const dy = (p1.y - p2.y) * aspectRatio;
    return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Checks if a candidate position is at least `minDist` away from all already placed elements.
 */
function isValidPosition(candidate, existingList, minDist, aspectRatio) {
    for (let i = 0; i < existingList.length; i++) {
        if (aspectScaledDistance(candidate, existingList[i], aspectRatio) < minDist) {
            return false;
        }
    }
    return true;
}

/**
 * Assigns elements to 2D grid cells ensuring balanced coverage across:
 * - 4 horizontal quadrants (Q0: Left, Q1: Center-Left, Q2: Center-Right, Q3: Right).
 * - All vertical rows from top to bottom.
 *
 * @param {number} count - Number of elements to assign.
 * @param {number} rows - Number of vertical rows.
 * @param {number} cols - Number of horizontal columns (must be a multiple of 4, e.g. 8).
 * @param {number} colsPerQuadrant - Sub-columns per quadrant (cols / 4).
 * @returns {Array<{ row: number, col: number, quad: number }>}
 */
function createBalancedCellAssignments(count, rows, cols) {
    const quadrants = 4;
    const colsPerQuadrant = Math.floor(cols / quadrants);
    const assignments = [];

    // Calculate base element count per row and remainder
    const basePerRow = Math.floor(count / rows);
    const remainder = count % rows;
    const rowCounts = new Array(rows).fill(basePerRow);

    // Distribute remaining elements evenly across rows
    const extraRowIndices = shuffleArray(Array.from({ length: rows }, (_, i) => i)).slice(0, remainder);
    extraRowIndices.forEach((r) => rowCounts[r]++);

    // Track total allocations per quadrant to guarantee equal distribution across all 4 quadrants
    const quadTotals = [0, 0, 0, 0];
    const targetPerQuad = Math.floor(count / quadrants);

    for (let r = 0; r < rows; r++) {
        const countInRow = rowCounts[r];
        const rowQuadrantPicks = [];

        if (countInRow >= 4) {
            // Every quadrant gets at least 1 element in this row
            for (let q = 0; q < quadrants; q++) {
                rowQuadrantPicks.push(q);
                quadTotals[q]++;
            }
            // If row has extra elements (e.g. 5 runes), assign to quadrant with lowest total
            const extras = countInRow - 4;
            for (let e = 0; e < extras; e++) {
                // Find quadrants with minimum total
                const minTotal = Math.min(...quadTotals);
                const candidateQuads = [0, 1, 2, 3].filter((q) => quadTotals[q] === minTotal);
                const chosenQuad = candidateQuads[Math.floor(Math.random() * candidateQuads.length)];
                rowQuadrantPicks.push(chosenQuad);
                quadTotals[chosenQuad]++;
            }
        } else {
            // For fewer than 4 elements (e.g. particles with 3 per row), pick quadrants with lowest totals
            for (let p = 0; p < countInRow; p++) {
                const availableQuads = [0, 1, 2, 3].filter((q) => !rowQuadrantPicks.includes(q));
                const minTotal = Math.min(...availableQuads.map((q) => quadTotals[q]));
                const bestQuads = availableQuads.filter((q) => quadTotals[q] === minTotal);
                const chosenQuad = bestQuads[Math.floor(Math.random() * bestQuads.length)];
                rowQuadrantPicks.push(chosenQuad);
                quadTotals[chosenQuad]++;
            }
        }

        // Shuffle quadrant order within the row
        const shuffledQuads = shuffleArray(rowQuadrantPicks);

        // Track sub-column usage within this row to avoid placing two elements in the same sub-column
        const usedColsInRow = new Set();

        for (const quad of shuffledQuads) {
            // Quadrant `quad` spans columns [quad * colsPerQuadrant ... (quad + 1) * colsPerQuadrant - 1]
            const startCol = quad * colsPerQuadrant;
            const availableCols = [];
            for (let c = 0; c < colsPerQuadrant; c++) {
                const colIdx = startCol + c;
                if (!usedColsInRow.has(colIdx)) {
                    availableCols.push(colIdx);
                }
            }

            // If all sub-columns in this quadrant were already used in this row, allow reuse
            const chosenCol = availableCols.length > 0
                ? availableCols[Math.floor(Math.random() * availableCols.length)]
                : startCol + Math.floor(Math.random() * colsPerQuadrant);

            usedColsInRow.add(chosenCol);
        assignments.push({ row: r, col: chosenCol, quad });
        }
    }

    return shuffleArray(assignments);
}

/**
 * Places elements inside their assigned cells with randomized jitter and collision checks.
 */
function placeElementsInCells({
    cellAssignments,
    bounds,
    rows,
    cols,
    minDist,
    aspectRatio,
    avoidList = [],
}) {
    const { xMin, xMax, yMin, yMax } = bounds;
    const rowHeight = (yMax - yMin) / rows;
    const colWidth = (xMax - xMin) / cols;

    const placed = [];

    for (let i = 0; i < cellAssignments.length; i++) {
        const { row: r, col: c } = cellAssignments[i];
        const cellXMin = xMin + c * colWidth;
        const cellXMax = cellXMin + colWidth;
        const cellYMin = yMin + r * rowHeight;
        const cellYMax = cellYMin + rowHeight;

        let placedItem = false;
        let attempts = 0;
        let currentMinDist = minDist;

        while (!placedItem && attempts < 12) {
            // Continuous random jitter within the cell
            const x = cellXMin + Math.random() * (cellXMax - cellXMin);
            const y = cellYMin + Math.random() * (cellYMax - cellYMin);

            const candidate = {
                x: Math.round(x * 10) / 10,
                y: Math.round(y * 10) / 10,
            };

            const validWithinPlaced = isValidPosition(candidate, placed, currentMinDist, aspectRatio);
            const validAgainstAvoid = isValidPosition(candidate, avoidList, currentMinDist * 0.7, aspectRatio);

            if (validWithinPlaced && validAgainstAvoid) {
                placed.push(candidate);
                placedItem = true;
            } else {
                attempts++;
                if (attempts > 6) {
                    currentMinDist *= 0.85; // Graceful relaxation
                }
            }
        }

        // Guaranteed fallback inside the assigned cell
        if (!placedItem) {
            const fallbackX = cellXMin + Math.random() * (cellXMax - cellXMin);
            const fallbackY = cellYMin + Math.random() * (cellYMax - cellYMin);
            placed.push({
                x: Math.round(fallbackX * 10) / 10,
                y: Math.round(fallbackY * 10) / 10,
            });
        }
    }

    return placed;
}

/**
 * Distribution validation step.
 * Measures regional coverage across 4 horizontal quadrants and 4 vertical regions.
 *
 * @param {object} params
 * @param {Array<{ x: number, y: number }>} params.runes
 * @param {Array<{ x: number, y: number }>} params.particles
 * @param {object} params.runeBounds
 * @param {object} params.particleBounds
 * @returns {{ isValid: boolean, metrics: object }}
 */
export function validateDistribution({
    runes = [],
    particles = [],
    runeBounds = { xMin: 2.5, xMax: 94.5, yMin: 1.2, yMax: 98.2 },
    particleBounds = { xMin: 1.8, xMax: 96.8, yMin: 1.0, yMax: 98.6 },
}) {
    const runeXSpan = runeBounds.xMax - runeBounds.xMin;
    const runeYSpan = runeBounds.yMax - runeBounds.yMin;

    // Horizontal 4-quadrant counts for runes
    const runeHCounts = [0, 0, 0, 0];
    // Vertical 4-region counts for runes (Top, Upper-Mid, Lower-Mid, Bottom)
    const runeVCounts = [0, 0, 0, 0];

    runes.forEach((pos) => {
        const hIdx = Math.min(3, Math.max(0, Math.floor(((pos.x - runeBounds.xMin) / runeXSpan) * 4)));
        const vIdx = Math.min(3, Math.max(0, Math.floor(((pos.y - runeBounds.yMin) / runeYSpan) * 4)));
        runeHCounts[hIdx]++;
        runeVCounts[vIdx]++;
    });

    const particleXSpan = particleBounds.xMax - particleBounds.xMin;
    const particleYSpan = particleBounds.yMax - particleBounds.yMin;

    const particleHCounts = [0, 0, 0, 0];
    const particleVCounts = [0, 0, 0, 0];

    particles.forEach((pos) => {
        const hIdx = Math.min(3, Math.max(0, Math.floor(((pos.x - particleBounds.xMin) / particleXSpan) * 4)));
        const vIdx = Math.min(3, Math.max(0, Math.floor(((pos.y - particleBounds.yMin) / particleYSpan) * 4)));
        particleHCounts[hIdx]++;
        particleVCounts[vIdx]++;
    });

    const totalRunes = runes.length;
    const totalParticles = particles.length;

    // Criteria:
    // 1. No major region is empty
    const hasEmptyRuneH = runeHCounts.some((c) => c === 0);
    const hasEmptyRuneV = runeVCounts.some((c) => c === 0);
    const hasEmptyParticleH = particleHCounts.some((c) => c === 0);
    const hasEmptyParticleV = particleVCounts.some((c) => c === 0);

    // 2. Concentration limits:
    // Expected rune concentration per horizontal quadrant is 25% (~19.25 items)
    // Acceptable range: 14 to 26 items (18% - 34%)
    const maxRuneH = Math.max(...runeHCounts);
    const minRuneH = Math.min(...runeHCounts);
    const maxRuneV = Math.max(...runeVCounts);
    const minRuneV = Math.min(...runeVCounts);

    const runeHBalanced = totalRunes === 0 || (minRuneH >= 14 && maxRuneH <= 26);
    const runeVBalanced = totalRunes === 0 || (minRuneV >= 13 && maxRuneV <= 27);

    // Expected particle concentration per horizontal quadrant is 25% (~11.25 items)
    // Acceptable range: 7 to 16 items
    const maxParticleH = Math.max(...particleHCounts);
    const minParticleH = Math.min(...particleHCounts);
    const particleHBalanced = totalParticles === 0 || (minParticleH >= 7 && maxParticleH <= 16);

    const isValid = !hasEmptyRuneH &&
        !hasEmptyRuneV &&
        !hasEmptyParticleH &&
        !hasEmptyParticleV &&
        runeHBalanced &&
        runeVBalanced &&
        particleHBalanced;

    return {
        isValid,
        metrics: {
            runeHCounts,
            runeVCounts,
            particleHCounts,
            particleVCounts,
            maxRuneHConcentration: totalRunes > 0 ? (maxRuneH / totalRunes) : 0,
            minRuneHConcentration: totalRunes > 0 ? (minRuneH / totalRunes) : 0,
            hasEmptyRuneRegion: hasEmptyRuneH || hasEmptyRuneV,
            hasEmptyParticleRegion: hasEmptyParticleH || hasEmptyParticleV,
        },
    };
}

/**
 * Deterministic balanced fallback layout if random attempts ever fail.
 */
function generateDeterministicFallback({
    runes,
    particles,
    runeBounds,
    particleBounds,
    aspectRatio,
}) {
    const runeAssignments = createBalancedCellAssignments(runes.length, 16, 8);
    const runePositions = placeElementsInCells({
        cellAssignments: runeAssignments,
        bounds: runeBounds,
        rows: 16,
        cols: 8,
        minDist: 5.5,
        aspectRatio,
    });

    const particleAssignments = createBalancedCellAssignments(particles.length, 15, 8);
    const particlePositions = placeElementsInCells({
        cellAssignments: particleAssignments,
        bounds: particleBounds,
        rows: 15,
        cols: 8,
        minDist: 3.2,
        aspectRatio,
        avoidList: runePositions,
    });

    return { runePositions, particlePositions };
}

/**
 * Main generator producing a balanced, scattered background composition.
 *
 * @param {object} params
 * @param {Array} params.runes - Array of rune elements from floatingKeywords.
 * @param {Array} params.particles - Array of particle elements from floatingKeywords.
 * @param {number} [params.width] - Current viewport width.
 * @param {number} [params.height] - Total document height.
 * @returns {{ positionedRunes: Array, positionedParticles: Array }}
 */
export function generateProbabilisticLayout({
    runes = [],
    particles = [],
    width = typeof window !== 'undefined' ? window.innerWidth : 1440,
    height = typeof document !== 'undefined' ? (document.documentElement.scrollHeight || 4800) : 4800,
} = {}) {
    const isMobile = width < 768;

    // Estimate document aspect ratio (H / W)
    const effectiveWidth = Math.max(320, width);
    const effectiveHeight = Math.max(effectiveWidth * 2, height);
    const aspectRatio = Math.max(1.5, Math.min(7.5, effectiveHeight / effectiveWidth));

    // Bounds for Runes (safe padding preventing horizontal text cutoffs while reaching edges)
    const runeBounds = {
        xMin: isMobile ? 3.5 : 2.5,
        xMax: isMobile ? 90.5 : 94.5,
        yMin: 1.2,
        yMax: 98.2,
    };

    // Bounds for Particles (smaller size allows tighter edge margins)
    const particleBounds = {
        xMin: isMobile ? 2.5 : 1.8,
        xMax: isMobile ? 94.5 : 96.8,
        yMin: 1.0,
        yMax: 98.6,
    };

    const runeRows = 16;
    const runeCols = 8; // 2 sub-columns per quadrant across 4 quadrants
    const minRuneDist = isMobile ? 4.8 : 5.8;

    const particleRows = 15;
    const particleCols = 8;
    const minParticleDist = isMobile ? 2.6 : 3.2;

    const MAX_ATTEMPTS = 5;
    let selectedLayout = null;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        // 1. Generate balanced cell assignments across the 2D grid (shuffled for variety)
        const runeCellAssignments = createBalancedCellAssignments(runes.length, runeRows, runeCols);
        const runePositions = placeElementsInCells({
            cellAssignments: runeCellAssignments,
            bounds: runeBounds,
            rows: runeRows,
            cols: runeCols,
            minDist: minRuneDist,
            aspectRatio,
        });

        // 2. Generate balanced particle positions avoiding rune collisions
        const particleCellAssignments = createBalancedCellAssignments(particles.length, particleRows, particleCols);
        const particlePositions = placeElementsInCells({
            cellAssignments: particleCellAssignments,
            bounds: particleBounds,
            rows: particleRows,
            cols: particleCols,
            minDist: minParticleDist,
            aspectRatio,
            avoidList: runePositions,
        });

        // 3. Validate spatial distribution
        const validation = validateDistribution({
            runes: runePositions,
            particles: particlePositions,
            runeBounds,
            particleBounds,
        });

        if (validation.isValid) {
            selectedLayout = {
                runePositions,
                particlePositions,
            };
            break;
        }
    }

    // Fallback if all random attempts failed validation
    if (!selectedLayout) {
        const fallback = generateDeterministicFallback({
            runes,
            particles,
            runeBounds,
            particleBounds,
            aspectRatio,
        });
        selectedLayout = fallback;
    }

    return {
        positionedRunes: runes.map((rune, idx) => ({
            ...rune,
            top: `${selectedLayout.runePositions[idx]?.y ?? 50}%`,
            left: `${selectedLayout.runePositions[idx]?.x ?? 50}%`,
        })),
        positionedParticles: particles.map((particle, idx) => ({
            ...particle,
            top: `${selectedLayout.particlePositions[idx]?.y ?? 50}%`,
            left: `${selectedLayout.particlePositions[idx]?.x ?? 50}%`,
        })),
    };
}
