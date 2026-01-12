/**
 * ER Diagram Renderer
 * Renders database schema as an Entity-Relationship diagram on canvas
 */

class ERDiagramRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.tables = [];
        this.relationships = [];
        this.tablePositions = new Map();
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        this.isDragging = false;
        this.dragTarget = null;
        this.dragOffset = { x: 0, y: 0 };
        this.isPanning = false;
        this.lastPanPoint = { x: 0, y: 0 };

        // Relationship waypoints for custom line routing
        // key: "from-to" -> { startOffset: {x, y}, midPoint: {x, y}, endOffset: {x, y} }
        this.relationshipWaypoints = new Map();
        this.isDraggingWaypoint = false;
        this.draggingWaypointKey = null;
        this.draggingWaypointType = null; // 'start', 'mid', or 'end'
        this.hoveredWaypoint = null;
        this.hoveredWaypointType = null;

        // Double-click detection for table editing
        this.lastClickTime = 0;
        this.lastClickTarget = null;
        this.onTableDoubleClick = null; // Callback for table double-click

        // Style configuration
        this.styles = {
            table: {
                headerBg: '#4F46E5',
                headerText: '#FFFFFF',
                bodyBg: '#FFFFFF',
                bodyText: '#1F2937',
                border: '#E5E7EB',
                borderRadius: 8,
                shadow: 'rgba(0, 0, 0, 0.1)',
                width: 220,
                headerHeight: 36,
                rowHeight: 28,
                padding: 12,
                fontSize: 13,
                headerFontSize: 14,
                fontFamily: 'system'
            },
            column: {
                pkColor: '#F59E0B',
                fkColor: '#3B82F6',
                typeColor: '#6B7280',
                iconSize: 14
            },
            relationship: {
                lineColor: '#9CA3AF',
                lineWidth: 2,
                arrowSize: 10
            }
        };

        this.setupEventListeners();
    }

    /**
     * Update styles
     */
    updateStyles(newStyles) {
        this.styles = {
            table: { ...this.styles.table, ...newStyles.table },
            column: { ...this.styles.column, ...newStyles.column },
            relationship: { ...this.styles.relationship, ...newStyles.relationship }
        };
    }

    /**
     * Get font family string for canvas
     */
    getFontFamily() {
        const fontFamily = this.styles.table.fontFamily;
        if (fontFamily === 'system') {
            return '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        }
        return fontFamily;
    }

    /**
     * Get effective styles for a specific table (combines global styles with table-specific overrides)
     */
    getTableStyles(table) {
        if (!table.styles) {
            return this.styles.table;
        }

        // Merge global styles with table-specific styles
        return {
            ...this.styles.table,
            ...table.styles
        };
    }

    /**
     * Set up mouse event listeners for drag and pan
     */
    setupEventListeners() {
        this.canvas.addEventListener('mousedown', this.handleMouseDown.bind(this));
        this.canvas.addEventListener('mousemove', this.handleMouseMove.bind(this));
        this.canvas.addEventListener('mouseup', this.handleMouseUp.bind(this));
        this.canvas.addEventListener('mouseleave', this.handleMouseUp.bind(this));
        this.canvas.addEventListener('wheel', this.handleWheel.bind(this));

        // Touch events for mobile
        this.canvas.addEventListener('touchstart', this.handleTouchStart.bind(this));
        this.canvas.addEventListener('touchmove', this.handleTouchMove.bind(this));
        this.canvas.addEventListener('touchend', this.handleTouchEnd.bind(this));
    }

    /**
     * Handle mouse down event
     */
    handleMouseDown(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left - this.panX) / this.zoom;
        const y = (e.clientY - rect.top - this.panY) / this.zoom;
        const currentTime = Date.now();

        // Check if clicking on a waypoint (relationship control point)
        const waypointHit = this.findWaypointAt(x, y);
        if (waypointHit) {
            this.isDraggingWaypoint = true;
            this.draggingWaypointKey = waypointHit.key;
            this.draggingWaypointType = waypointHit.type; // 'start', 'mid', or 'end'
            this.canvas.style.cursor = 'move';
            return;
        }

        // Check if clicking on a table
        for (const [tableName, pos] of this.tablePositions) {
            const table = this.tables.find(t => t.name === tableName);
            if (!table) continue;

            const height = this.calculateTableHeight(table);

            if (x >= pos.x && x <= pos.x + this.styles.table.width &&
                y >= pos.y && y <= pos.y + height) {

                // Check for double-click
                if (this.lastClickTarget === tableName &&
                    currentTime - this.lastClickTime < 400) {
                    // Double-click detected - trigger callback
                    if (this.onTableDoubleClick) {
                        this.onTableDoubleClick(tableName, table);
                    }
                    this.lastClickTime = 0;
                    this.lastClickTarget = null;
                    return;
                }

                this.lastClickTime = currentTime;
                this.lastClickTarget = tableName;

                this.isDragging = true;
                this.dragTarget = tableName;
                this.dragOffset = { x: x - pos.x, y: y - pos.y };
                this.canvas.style.cursor = 'grabbing';
                return;
            }
        }

        // Reset double-click tracking when clicking elsewhere
        this.lastClickTime = 0;
        this.lastClickTarget = null;

        // Start panning
        this.isPanning = true;
        this.lastPanPoint = { x: e.clientX, y: e.clientY };
        this.canvas.style.cursor = 'grabbing';
    }

    /**
     * Handle mouse move event
     */
    handleMouseMove(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left - this.panX) / this.zoom;
        const y = (e.clientY - rect.top - this.panY) / this.zoom;

        if (this.isDraggingWaypoint && this.draggingWaypointKey) {
            // Update waypoint position based on which control point is being dragged
            let waypoint = this.relationshipWaypoints.get(this.draggingWaypointKey);
            if (!waypoint) {
                waypoint = { startOffset: null, midPoint: null, endOffset: null };
                this.relationshipWaypoints.set(this.draggingWaypointKey, waypoint);
            }

            // Get the relationship to find the table names
            const [fromTable, toTable] = this.draggingWaypointKey.split('-');

            if (this.draggingWaypointType === 'start') {
                // Calculate offset relative to the 'from' table's default connection point
                const fromPos = this.tablePositions.get(fromTable);
                const rel = this.relationships.find(r => r.from === fromTable && r.to === toTable);
                if (fromPos && rel) {
                    const base = this.getBaseConnectionPoints(rel);
                    if (base) {
                        waypoint.startOffset = {
                            dx: x - base.fromX,
                            dy: y - base.fromY
                        };
                    }
                }
            } else if (this.draggingWaypointType === 'end') {
                // Calculate offset relative to the 'to' table's default connection point
                const toPos = this.tablePositions.get(toTable);
                const rel = this.relationships.find(r => r.from === fromTable && r.to === toTable);
                if (toPos && rel) {
                    const base = this.getBaseConnectionPoints(rel);
                    if (base) {
                        waypoint.endOffset = {
                            dx: x - base.toX,
                            dy: y - base.toY
                        };
                    }
                }
            } else {
                // Mid point is stored as absolute position
                waypoint.midPoint = { x, y };
            }
            this.render();
        } else if (this.isDragging && this.dragTarget) {
            this.tablePositions.set(this.dragTarget, {
                x: x - this.dragOffset.x,
                y: y - this.dragOffset.y
            });
            this.render();
        } else if (this.isPanning) {
            const dx = e.clientX - this.lastPanPoint.x;
            const dy = e.clientY - this.lastPanPoint.y;
            this.panX += dx;
            this.panY += dy;
            this.lastPanPoint = { x: e.clientX, y: e.clientY };
            this.render();
        } else {
            // Update cursor based on hover
            const waypointHit = this.findWaypointAt(x, y);
            if (waypointHit) {
                this.hoveredWaypoint = waypointHit.key;
                this.hoveredWaypointType = waypointHit.type;
                this.canvas.style.cursor = 'move';
                this.render();
                return;
            }

            if (this.hoveredWaypoint) {
                this.hoveredWaypoint = null;
                this.hoveredWaypointType = null;
                this.render();
            }

            let overTable = false;
            for (const [tableName, pos] of this.tablePositions) {
                const table = this.tables.find(t => t.name === tableName);
                if (!table) continue;

                const height = this.calculateTableHeight(table);

                if (x >= pos.x && x <= pos.x + this.styles.table.width &&
                    y >= pos.y && y <= pos.y + height) {
                    overTable = true;
                    break;
                }
            }

            this.canvas.style.cursor = overTable ? 'grab' : 'default';
        }
    }

    /**
     * Handle mouse up event
     */
    handleMouseUp() {
        this.isDragging = false;
        this.dragTarget = null;
        this.isPanning = false;
        this.isDraggingWaypoint = false;
        this.draggingWaypointKey = null;
        this.draggingWaypointType = null;
        this.canvas.style.cursor = 'default';
    }

    /**
     * Handle mouse wheel for zoom
     */
    handleWheel(e) {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
        const newZoom = Math.min(Math.max(this.zoom * zoomFactor, 0.25), 3);

        // Zoom towards mouse position
        this.panX = mouseX - (mouseX - this.panX) * (newZoom / this.zoom);
        this.panY = mouseY - (mouseY - this.panY) * (newZoom / this.zoom);
        this.zoom = newZoom;

        this.render();
        this.onZoomChange && this.onZoomChange(this.zoom);
    }

    /**
     * Handle touch start
     */
    handleTouchStart(e) {
        if (e.touches.length === 1) {
            const touch = e.touches[0];
            this.handleMouseDown({ clientX: touch.clientX, clientY: touch.clientY });
        }
    }

    /**
     * Handle touch move
     */
    handleTouchMove(e) {
        if (e.touches.length === 1) {
            e.preventDefault();
            const touch = e.touches[0];
            this.handleMouseMove({ clientX: touch.clientX, clientY: touch.clientY });
        }
    }

    /**
     * Handle touch end
     */
    handleTouchEnd() {
        this.handleMouseUp();
    }

    /**
     * Set zoom level
     */
    setZoom(zoom) {
        this.zoom = Math.min(Math.max(zoom, 0.25), 3);
        this.render();
    }

    /**
     * Reset zoom and pan
     */
    resetView() {
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        this.render();
    }

    /**
     * Render the schema
     */
    renderSchema(schema) {
        this.tables = schema.tables;
        this.relationships = schema.relationships;

        // Calculate initial positions if not set
        this.calculateInitialPositions();

        this.render();
    }

    /**
     * Calculate initial table positions using a hierarchical layout
     */
    calculateInitialPositions() {
        const padding = 80;
        const horizontalGap = 150;
        const verticalGap = 100;
        const tableWidth = this.styles.table.width;

        // Build a dependency graph to determine hierarchy
        const dependsOn = new Map(); // table -> tables it references
        const referencedBy = new Map(); // table -> tables that reference it

        this.tables.forEach(t => {
            dependsOn.set(t.name, new Set());
            referencedBy.set(t.name, new Set());
        });

        // Analyze relationships
        for (const rel of this.relationships) {
            if (dependsOn.has(rel.from) && referencedBy.has(rel.to)) {
                dependsOn.get(rel.from).add(rel.to);
                referencedBy.get(rel.to).add(rel.from);
            }
        }

        // Calculate levels (parent tables at top, children below)
        const levels = new Map();
        const visited = new Set();

        // Find root tables (tables that are only referenced, not referencing others, or have most references)
        const roots = this.tables.filter(t => dependsOn.get(t.name).size === 0);

        // If no clear roots, use tables that are most referenced
        if (roots.length === 0) {
            const sortedByRefs = [...this.tables].sort((a, b) => {
                const scoreA = referencedBy.get(a.name).size - dependsOn.get(a.name).size;
                const scoreB = referencedBy.get(b.name).size - dependsOn.get(b.name).size;
                return scoreB - scoreA;
            });
            // Take top tables as roots
            const topCount = Math.min(3, Math.ceil(this.tables.length / 3));
            for (let i = 0; i < topCount && i < sortedByRefs.length; i++) {
                roots.push(sortedByRefs[i]);
            }
        }

        // BFS to assign levels
        const queue = roots.map(t => ({ name: t.name, level: 0 }));
        roots.forEach(t => {
            levels.set(t.name, 0);
            visited.add(t.name);
        });

        while (queue.length > 0) {
            const { name, level } = queue.shift();

            // Find tables that reference this one (children)
            for (const childName of referencedBy.get(name) || []) {
                if (!visited.has(childName)) {
                    visited.add(childName);
                    const newLevel = level + 1;
                    levels.set(childName, newLevel);
                    queue.push({ name: childName, level: newLevel });
                }
            }
        }

        // Assign remaining unvisited tables to appropriate levels
        this.tables.forEach(t => {
            if (!levels.has(t.name)) {
                // Place isolated tables based on their relationship count
                const refCount = referencedBy.get(t.name).size;
                const depCount = dependsOn.get(t.name).size;

                if (depCount > 0) {
                    // Has dependencies, place at end
                    const maxLevel = Math.max(0, ...levels.values());
                    levels.set(t.name, maxLevel + 1);
                } else {
                    // No dependencies, place at beginning
                    levels.set(t.name, 0);
                }
            }
        });

        // Group tables by level
        const tablesByLevel = new Map();
        for (const [tableName, level] of levels) {
            if (!tablesByLevel.has(level)) {
                tablesByLevel.set(level, []);
            }
            tablesByLevel.get(level).push(tableName);
        }

        // Sort levels
        const sortedLevels = [...tablesByLevel.keys()].sort((a, b) => a - b);

        // Initial ordering: place tables with no dependencies first, sorted by importance
        // For root level (level 0), arrange tables with most dependencies at edges
        for (let i = 0; i < sortedLevels.length; i++) {
            const level = sortedLevels[i];
            const tablesInLevel = tablesByLevel.get(level);

            if (i === 0) {
                // For root level, spread out important tables to minimize crossings
                // Place tables with most children at the edges (left and right)
                tablesInLevel.sort((a, b) => {
                    const childrenA = referencedBy.get(a)?.size || 0;
                    const childrenB = referencedBy.get(b)?.size || 0;
                    // Secondary sort by name for consistency
                    if (childrenA === childrenB) {
                        return a.localeCompare(b);
                    }
                    return childrenB - childrenA;
                });
            } else {
                // For non-root levels, sort by parent relationships to minimize crossings
                tablesInLevel.sort((a, b) => {
                    const parentsA = [...dependsOn.get(a)];
                    const parentsB = [...dependsOn.get(b)];

                    // If one table has parents and the other doesn't, prioritize the one with parents
                    if (parentsA.length === 0 && parentsB.length > 0) return 1;
                    if (parentsB.length === 0 && parentsA.length > 0) return -1;

                    // Calculate average parent position
                    let avgPosA = 0;
                    let avgPosB = 0;

                    if (parentsA.length > 0) {
                        avgPosA = parentsA.reduce((sum, parent) => {
                            const parentLevel = levels.get(parent);
                            const parentLevelTables = tablesByLevel.get(parentLevel);
                            return sum + (parentLevelTables ? parentLevelTables.indexOf(parent) : 0);
                        }, 0) / parentsA.length;
                    }

                    if (parentsB.length > 0) {
                        avgPosB = parentsB.reduce((sum, parent) => {
                            const parentLevel = levels.get(parent);
                            const parentLevelTables = tablesByLevel.get(parentLevel);
                            return sum + (parentLevelTables ? parentLevelTables.indexOf(parent) : 0);
                        }, 0) / parentsB.length;
                    }

                    // Secondary sort by number of children (more connected tables in center)
                    if (Math.abs(avgPosA - avgPosB) < 0.1) {
                        const childrenA = referencedBy.get(a)?.size || 0;
                        const childrenB = referencedBy.get(b)?.size || 0;
                        return childrenB - childrenA;
                    }

                    return avgPosA - avgPosB;
                });
            }
        }

        // Position tables level by level
        let currentY = padding;

        for (const level of sortedLevels) {
            const tablesInLevel = tablesByLevel.get(level);
            const levelTableCount = tablesInLevel.length;

            // Calculate max height in this level
            let maxHeight = 0;
            for (const tableName of tablesInLevel) {
                const table = this.tables.find(t => t.name === tableName);
                if (table) {
                    maxHeight = Math.max(maxHeight, this.calculateTableHeight(table));
                }
            }

            // Calculate total width needed for this level
            const totalWidth = levelTableCount * tableWidth + (levelTableCount - 1) * horizontalGap;
            let startX = padding;

            // Center the level if it has fewer tables than others
            const maxTablesInAnyLevel = Math.max(...[...tablesByLevel.values()].map(arr => arr.length));
            const maxLevelWidth = maxTablesInAnyLevel * tableWidth + (maxTablesInAnyLevel - 1) * horizontalGap;
            if (totalWidth < maxLevelWidth) {
                startX = padding + (maxLevelWidth - totalWidth) / 2;
            }

            // Position each table in this level
            tablesInLevel.forEach((tableName, index) => {
                const x = startX + index * (tableWidth + horizontalGap);
                this.tablePositions.set(tableName, { x, y: currentY });
            });

            currentY += maxHeight + verticalGap;
        }

        // Apply crossing minimization
        this.minimizeCrossings(tablesByLevel, sortedLevels, dependsOn, referencedBy, levels);

        // Run overlap resolution to ensure no tables overlap
        this.resolveOverlaps();
    }

    /**
     * Minimize line crossings using barycenter heuristic with multiple passes
     */
    minimizeCrossings(tablesByLevel, sortedLevels, dependsOn, referencedBy, levels) {
        const maxIterations = 10;  // Increased iterations for better convergence
        const tableWidth = this.styles.table.width;
        const horizontalGap = 150;
        const padding = 80;

        for (let iter = 0; iter < maxIterations; iter++) {
            // Forward pass (top to bottom)
            for (let i = 1; i < sortedLevels.length; i++) {
                const level = sortedLevels[i];
                const tablesInLevel = tablesByLevel.get(level);

                // Calculate barycenter for each table based on ALL parent positions
                const barycenters = tablesInLevel.map(tableName => {
                    const parents = [...dependsOn.get(tableName)].filter(p => levels.get(p) < level);

                    if (parents.length === 0) {
                        // No parents - keep current order
                        const currentIndex = tablesInLevel.indexOf(tableName);
                        const pos = this.tablePositions.get(tableName);
                        return { name: tableName, value: pos ? pos.x : currentIndex * 1000 };
                    }

                    // Calculate weighted average based on parent positions
                    const sum = parents.reduce((acc, parent) => {
                        const pos = this.tablePositions.get(parent);
                        return acc + (pos ? pos.x + this.styles.table.width / 2 : 0);
                    }, 0);

                    return { name: tableName, value: sum / parents.length };
                });

                // Sort by barycenter
                barycenters.sort((a, b) => a.value - b.value);

                // Update positions
                const levelTableCount = tablesInLevel.length;
                const totalWidth = levelTableCount * tableWidth + (levelTableCount - 1) * horizontalGap;
                const maxTablesInAnyLevel = Math.max(...[...tablesByLevel.values()].map(arr => arr.length));
                const maxLevelWidth = maxTablesInAnyLevel * tableWidth + (maxTablesInAnyLevel - 1) * horizontalGap;
                let startX = totalWidth < maxLevelWidth ? padding + (maxLevelWidth - totalWidth) / 2 : padding;

                barycenters.forEach((item, index) => {
                    const pos = this.tablePositions.get(item.name);
                    if (pos) {
                        pos.x = startX + index * (tableWidth + horizontalGap);
                    }
                });
            }

            // Backward pass (bottom to top)
            for (let i = sortedLevels.length - 2; i >= 0; i--) {
                const level = sortedLevels[i];
                const tablesInLevel = tablesByLevel.get(level);

                // Calculate barycenter for each table based on ALL child positions
                const barycenters = tablesInLevel.map(tableName => {
                    const children = [...referencedBy.get(tableName)].filter(c => levels.get(c) > level);

                    if (children.length === 0) {
                        // No children - keep current position
                        const pos = this.tablePositions.get(tableName);
                        return { name: tableName, value: pos ? pos.x : 0 };
                    }

                    // Calculate weighted average based on child positions
                    const sum = children.reduce((acc, child) => {
                        const pos = this.tablePositions.get(child);
                        return acc + (pos ? pos.x + this.styles.table.width / 2 : 0);
                    }, 0);

                    return { name: tableName, value: sum / children.length };
                });

                // Sort by barycenter
                barycenters.sort((a, b) => a.value - b.value);

                // Update positions
                const levelTableCount = tablesInLevel.length;
                const totalWidth = levelTableCount * tableWidth + (levelTableCount - 1) * horizontalGap;
                const maxTablesInAnyLevel = Math.max(...[...tablesByLevel.values()].map(arr => arr.length));
                const maxLevelWidth = maxTablesInAnyLevel * tableWidth + (maxTablesInAnyLevel - 1) * horizontalGap;
                let startX = totalWidth < maxLevelWidth ? padding + (maxLevelWidth - totalWidth) / 2 : padding;

                barycenters.forEach((item, index) => {
                    const pos = this.tablePositions.get(item.name);
                    if (pos) {
                        pos.x = startX + index * (tableWidth + horizontalGap);
                    }
                });
            }
        }
    }

    /**
     * Resolve any remaining overlaps between tables
     */
    resolveOverlaps() {
        const tableWidth = this.styles.table.width;
        const minGapX = 60;
        const minGapY = 40;
        const maxIterations = 50;

        for (let iteration = 0; iteration < maxIterations; iteration++) {
            let hasOverlap = false;

            for (const tableA of this.tables) {
                const posA = this.tablePositions.get(tableA.name);
                const heightA = this.calculateTableHeight(tableA);

                for (const tableB of this.tables) {
                    if (tableA.name === tableB.name) continue;

                    const posB = this.tablePositions.get(tableB.name);
                    const heightB = this.calculateTableHeight(tableB);

                    // Check for overlap
                    const overlapX = !(posA.x + tableWidth + minGapX < posB.x || posB.x + tableWidth + minGapX < posA.x);
                    const overlapY = !(posA.y + heightA + minGapY < posB.y || posB.y + heightB + minGapY < posA.y);

                    if (overlapX && overlapY) {
                        hasOverlap = true;

                        // Calculate push direction
                        const centerAX = posA.x + tableWidth / 2;
                        const centerAY = posA.y + heightA / 2;
                        const centerBX = posB.x + tableWidth / 2;
                        const centerBY = posB.y + heightB / 2;

                        const dx = centerBX - centerAX;
                        const dy = centerBY - centerAY;

                        // Push tables apart
                        const pushStrength = 20;
                        if (Math.abs(dx) > Math.abs(dy)) {
                            // Push horizontally
                            if (dx > 0) {
                                posB.x += pushStrength;
                            } else {
                                posB.x -= pushStrength;
                            }
                        } else {
                            // Push vertically
                            if (dy > 0) {
                                posB.y += pushStrength;
                            } else {
                                posB.y -= pushStrength;
                            }
                        }
                    }
                }
            }

            if (!hasOverlap) break;
        }

        // Ensure all positions are positive
        let minX = Infinity, minY = Infinity;
        for (const pos of this.tablePositions.values()) {
            minX = Math.min(minX, pos.x);
            minY = Math.min(minY, pos.y);
        }

        if (minX < 40 || minY < 40) {
            const offsetX = minX < 40 ? 40 - minX : 0;
            const offsetY = minY < 40 ? 40 - minY : 0;
            for (const pos of this.tablePositions.values()) {
                pos.x += offsetX;
                pos.y += offsetY;
            }
        }
    }

    /**
     * Main render function
     */
    render() {
        // Clear canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // Apply transformations
        this.ctx.save();
        this.ctx.translate(this.panX, this.panY);
        this.ctx.scale(this.zoom, this.zoom);

        // Draw relationships first (behind tables)
        this.drawRelationships();

        // Draw tables on top
        for (const table of this.tables) {
            this.drawTable(table);
        }

        // Draw waypoint handles on top of everything
        this.drawWaypoints();

        this.ctx.restore();
    }

    /**
     * Find a waypoint control point at the given coordinates
     * Returns { key, type: 'start'|'mid'|'end', rel, pos } or null
     */
    findWaypointAt(x, y) {
        const hitRadius = 12;

        for (const rel of this.relationships) {
            const key = `${rel.from}-${rel.to}`;
            const controlPoints = this.getRelationshipControlPoints(rel);

            if (controlPoints) {
                // Check each control point (start, mid, end)
                for (const type of ['start', 'mid', 'end']) {
                    const pos = controlPoints[type];
                    if (pos) {
                        const dx = x - pos.x;
                        const dy = y - pos.y;
                        const distance = Math.sqrt(dx * dx + dy * dy);

                        if (distance <= hitRadius) {
                            return { key, type, rel, pos };
                        }
                    }
                }
            }
        }

        return null;
    }

    /**
     * Get the base connection points for a relationship (before any custom waypoint adjustments)
     */
    getBaseConnectionPoints(rel) {
        const fromPos = this.tablePositions.get(rel.from);
        const toPos = this.tablePositions.get(rel.to);

        if (!fromPos || !toPos) return null;

        const fromTable = this.tables.find(t => t.name === rel.from);
        const toTable = this.tables.find(t => t.name === rel.to);

        if (!fromTable || !toTable) return null;

        const fromColIndex = fromTable.columns.findIndex(c => c.name === rel.fromColumn);
        const toColIndex = toTable.columns.findIndex(c => c.name === rel.toColumn);

        let fromY = fromPos.y + this.styles.table.headerHeight +
            (fromColIndex >= 0 ? fromColIndex : 0) * this.styles.table.rowHeight +
            this.styles.table.rowHeight / 2;

        let toY = toPos.y + this.styles.table.headerHeight +
            (toColIndex >= 0 ? toColIndex : 0) * this.styles.table.rowHeight +
            this.styles.table.rowHeight / 2;

        const tableWidth = this.styles.table.width;

        let fromX, toX;
        if (fromPos.x + tableWidth + 30 < toPos.x) {
            fromX = fromPos.x + tableWidth;
            toX = toPos.x;
        } else if (toPos.x + tableWidth + 30 < fromPos.x) {
            fromX = fromPos.x;
            toX = toPos.x + tableWidth;
        } else {
            if (fromPos.x <= toPos.x) {
                fromX = fromPos.x + tableWidth;
                toX = toPos.x + tableWidth;
            } else {
                fromX = fromPos.x;
                toX = toPos.x;
            }
        }

        return { fromX, fromY, toX, toY };
    }

    /**
     * Get all three control points for a relationship (start, mid, end)
     */
    getRelationshipControlPoints(rel) {
        const base = this.getBaseConnectionPoints(rel);
        if (!base) return null;

        const { fromX, fromY, toX, toY } = base;
        const key = `${rel.from}-${rel.to}`;
        const customWaypoint = this.relationshipWaypoints.get(key);

        // Calculate default positions
        let startPoint = { x: fromX, y: fromY };
        let midPoint = { x: (fromX + toX) / 2, y: (fromY + toY) / 2 };
        let endPoint = { x: toX, y: toY };

        // Apply custom waypoints if they exist
        if (customWaypoint) {
            if (customWaypoint.startOffset) {
                // Apply relative offset from the base connection point
                startPoint = {
                    x: fromX + customWaypoint.startOffset.dx,
                    y: fromY + customWaypoint.startOffset.dy
                };
            }
            if (customWaypoint.midPoint) {
                // Mid point is stored as absolute position
                midPoint = customWaypoint.midPoint;
            }
            if (customWaypoint.endOffset) {
                // Apply relative offset from the base connection point
                endPoint = {
                    x: toX + customWaypoint.endOffset.dx,
                    y: toY + customWaypoint.endOffset.dy
                };
            }
        }

        return { start: startPoint, mid: midPoint, end: endPoint, base };
    }

    /**
     * Get the current waypoint position for a relationship (for backwards compatibility)
     */
    getWaypointPosition(rel) {
        const controlPoints = this.getRelationshipControlPoints(rel);
        if (!controlPoints) return null;
        return controlPoints.mid;
    }

    /**
     * Draw all relationship lines
     */
    drawRelationships() {
        // Group relationships by their target table to offset overlapping lines
        const relsByTarget = new Map();
        for (const rel of this.relationships) {
            const key = rel.to;
            if (!relsByTarget.has(key)) {
                relsByTarget.set(key, []);
            }
            relsByTarget.get(key).push(rel);
        }

        // Draw each relationship with an index for offset calculation
        let globalIndex = 0;
        for (const [target, rels] of relsByTarget) {
            rels.forEach((rel, localIndex) => {
                this.drawRelationship(rel, localIndex);
                globalIndex++;
            });
        }
    }

    /**
     * Draw a single relationship line
     */
    drawRelationship(rel, relIndex = 0) {
        const fromPos = this.tablePositions.get(rel.from);
        const toPos = this.tablePositions.get(rel.to);

        if (!fromPos || !toPos) return;

        const fromTable = this.tables.find(t => t.name === rel.from);
        const toTable = this.tables.find(t => t.name === rel.to);

        if (!fromTable || !toTable) return;

        // Get the control points for this relationship
        const controlPoints = this.getRelationshipControlPoints(rel);
        if (!controlPoints) return;

        const { start, mid, end, base } = controlPoints;
        const relKey = `${rel.from}-${rel.to}`;
        const customWaypoint = this.relationshipWaypoints.get(relKey);

        // Determine connection sides based on base positions
        const tableWidth = this.styles.table.width;
        const fromTableHeight = this.calculateTableHeight(fromTable);
        const toTableHeight = this.calculateTableHeight(toTable);

        const fromCenterX = fromPos.x + tableWidth / 2;
        const toCenterX = toPos.x + tableWidth / 2;
        const fromCenterY = fromPos.y + fromTableHeight / 2;
        const toCenterY = toPos.y + toTableHeight / 2;

        const horizontalDistance = Math.abs(fromCenterX - toCenterX);
        const verticalDistance = Math.abs(fromCenterY - toCenterY);

        let fromSide, toSide;

        if (horizontalDistance > verticalDistance) {
            if (fromPos.x + tableWidth + 20 < toPos.x) {
                fromSide = 'right';
                toSide = 'left';
            } else if (toPos.x + tableWidth + 20 < fromPos.x) {
                fromSide = 'left';
                toSide = 'right';
            } else {
                if (fromCenterY < toCenterY) {
                    fromSide = 'bottom';
                    toSide = 'top';
                } else {
                    fromSide = 'top';
                    toSide = 'bottom';
                }
            }
        } else {
            if (fromPos.y + fromTableHeight + 20 < toPos.y) {
                fromSide = 'bottom';
                toSide = 'top';
            } else if (toPos.y + toTableHeight + 20 < fromPos.y) {
                fromSide = 'top';
                toSide = 'bottom';
            } else {
                if (fromCenterX <= toCenterX) {
                    fromSide = 'right';
                    toSide = 'left';
                } else {
                    fromSide = 'left';
                    toSide = 'right';
                }
            }
        }

        // Calculate offset for this relationship to prevent line overlap
        const lineOffset = relIndex * 8;

        // Draw shadow/outline first for better visibility
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
        this.ctx.lineWidth = this.styles.relationship.lineWidth + 2;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';

        // Draw the line using control points
        const drawLinePath = () => {
            const hasCustomStart = customWaypoint && customWaypoint.startOffset;
            const hasCustomMid = customWaypoint && customWaypoint.midPoint;
            const hasCustomEnd = customWaypoint && customWaypoint.endOffset;

            // Determine actual start and end points
            const actualStart = hasCustomStart ? start : { x: base.fromX, y: base.fromY };
            const actualEnd = hasCustomEnd ? end : { x: base.toX, y: base.toY };

            this.ctx.moveTo(actualStart.x, actualStart.y);

            if (hasCustomMid || hasCustomStart || hasCustomEnd) {
                // Use custom routing through control points
                // Route: start -> mid -> end with smooth corners
                this.ctx.lineTo(mid.x, actualStart.y);
                this.ctx.lineTo(mid.x, mid.y);
                this.ctx.lineTo(mid.x, actualEnd.y);
                this.ctx.lineTo(actualEnd.x, actualEnd.y);
            } else {
                // Default orthogonal routing
                if (fromSide === toSide) {
                    if (fromSide === 'right' || fromSide === 'left') {
                        const routeOffset = (fromSide === 'right' ? 1 : -1) * (40 + lineOffset);
                        const waypointX = base.fromX + routeOffset;
                        this.ctx.lineTo(waypointX, base.fromY);
                        this.ctx.lineTo(waypointX, base.toY);
                        this.ctx.lineTo(base.toX, base.toY);
                    } else {
                        const routeOffset = (fromSide === 'bottom' ? 1 : -1) * (40 + lineOffset);
                        const waypointY = base.fromY + routeOffset;
                        this.ctx.lineTo(base.fromX, waypointY);
                        this.ctx.lineTo(base.toX, waypointY);
                        this.ctx.lineTo(base.toX, base.toY);
                    }
                } else if ((fromSide === 'left' || fromSide === 'right') && (toSide === 'left' || toSide === 'right')) {
                    const waypointX = (base.fromX + base.toX) / 2 + lineOffset;
                    this.ctx.lineTo(waypointX, base.fromY);
                    this.ctx.lineTo(waypointX, base.toY);
                    this.ctx.lineTo(base.toX, base.toY);
                } else if ((fromSide === 'top' || fromSide === 'bottom') && (toSide === 'top' || toSide === 'bottom')) {
                    const waypointY = (base.fromY + base.toY) / 2 + lineOffset;
                    this.ctx.lineTo(base.fromX, waypointY);
                    this.ctx.lineTo(base.toX, waypointY);
                    this.ctx.lineTo(base.toX, base.toY);
                } else {
                    this.ctx.lineTo(base.fromX, base.toY);
                    this.ctx.lineTo(base.toX, base.toY);
                }
            }
        };

        // Draw outline/shadow first
        this.ctx.beginPath();
        drawLinePath();
        this.ctx.stroke();

        // Draw main line on top
        this.ctx.beginPath();
        this.ctx.strokeStyle = this.styles.relationship.lineColor;
        this.ctx.lineWidth = this.styles.relationship.lineWidth;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        drawLinePath();
        this.ctx.stroke();

        // Get actual endpoints for drawing notations
        const hasCustomStart = customWaypoint && customWaypoint.startOffset;
        const hasCustomEnd = customWaypoint && customWaypoint.endOffset;
        const actualStartX = hasCustomStart ? start.x : base.fromX;
        const actualStartY = hasCustomStart ? start.y : base.fromY;
        const actualEndX = hasCustomEnd ? end.x : base.toX;
        const actualEndY = hasCustomEnd ? end.y : base.toY;

        // Draw crow's foot notation for many-to-one at the "one" side (target/parent table)
        let toDirection;
        if (toSide === 'left') toDirection = { x: 1, y: 0 };
        else if (toSide === 'right') toDirection = { x: -1, y: 0 };
        else if (toSide === 'top') toDirection = { x: 0, y: 1 };
        else toDirection = { x: 0, y: -1 };

        this.drawCrowsFoot(actualEndX, actualEndY, toDirection);

        // Draw one notation at from end (the "many" side)
        let fromDirection;
        if (fromSide === 'right') fromDirection = { x: 1, y: 0 };
        else if (fromSide === 'left') fromDirection = { x: -1, y: 0 };
        else if (fromSide === 'bottom') fromDirection = { x: 0, y: 1 };
        else fromDirection = { x: 0, y: -1 };

        this.drawOneMark(actualStartX, actualStartY, fromDirection);
    }

    /**
     * Draw all waypoint handles on top of everything else
     */
    drawWaypoints() {
        for (const rel of this.relationships) {
            const relKey = `${rel.from}-${rel.to}`;
            const controlPoints = this.getRelationshipControlPoints(rel);

            if (controlPoints) {
                // Draw all three control points: start, mid, end
                this.drawWaypointHandle(controlPoints.start.x, controlPoints.start.y, relKey, 'start');
                this.drawWaypointHandle(controlPoints.mid.x, controlPoints.mid.y, relKey, 'mid');
                this.drawWaypointHandle(controlPoints.end.x, controlPoints.end.y, relKey, 'end');
            }
        }
    }

    /**
     * Draw a draggable waypoint handle
     * @param {number} x - X coordinate
     * @param {number} y - Y coordinate
     * @param {string} relKey - Relationship key (from-to)
     * @param {string} waypointType - Type of waypoint: 'start', 'mid', or 'end'
     */
    drawWaypointHandle(x, y, relKey, waypointType = 'mid') {
        const isHovered = this.hoveredWaypoint === relKey && this.hoveredWaypointType === waypointType;
        const isDragging = this.draggingWaypointKey === relKey && this.draggingWaypointType === waypointType;

        // Different sizes for different control point types
        let baseRadius;
        if (waypointType === 'mid') {
            baseRadius = 8; // Middle point is larger
        } else {
            baseRadius = 6; // Start and end points are smaller
        }

        const radius = isHovered || isDragging ? baseRadius + 4 : baseRadius;

        this.ctx.beginPath();

        // Use different shapes for different control points
        if (waypointType === 'mid') {
            // Circle for middle point
            this.ctx.arc(x, y, radius, 0, Math.PI * 2);
        } else {
            // Diamond shape for start/end points
            this.ctx.moveTo(x, y - radius);
            this.ctx.lineTo(x + radius, y);
            this.ctx.lineTo(x, y + radius);
            this.ctx.lineTo(x - radius, y);
            this.ctx.closePath();
        }

        // Different colors for different control point types
        if (isDragging) {
            this.ctx.fillStyle = '#4F46E5';
            this.ctx.strokeStyle = '#FFFFFF';
            this.ctx.lineWidth = 3;
        } else if (isHovered) {
            this.ctx.fillStyle = '#818CF8';
            this.ctx.strokeStyle = '#FFFFFF';
            this.ctx.lineWidth = 2;
        } else {
            // Different colors for start (green), mid (blue), end (orange)
            if (waypointType === 'start') {
                this.ctx.fillStyle = 'rgba(34, 197, 94, 0.7)'; // Green
            } else if (waypointType === 'end') {
                this.ctx.fillStyle = 'rgba(249, 115, 22, 0.7)'; // Orange
            } else {
                this.ctx.fillStyle = 'rgba(79, 70, 229, 0.7)'; // Blue for mid
            }
            this.ctx.strokeStyle = 'rgba(255, 255, 255, 1)';
            this.ctx.lineWidth = 2;
        }

        this.ctx.fill();
        this.ctx.stroke();
    }

    /**
     * Draw crow's foot (many) notation
     */
    drawCrowsFoot(x, y, direction) {
        const size = this.styles.relationship.arrowSize;

        this.ctx.beginPath();
        this.ctx.strokeStyle = this.styles.relationship.lineColor;
        this.ctx.lineWidth = this.styles.relationship.lineWidth;

        // Three lines forming crow's foot based on direction
        if (direction.x !== 0) {
            // Horizontal direction
            this.ctx.moveTo(x, y);
            this.ctx.lineTo(x + direction.x * size, y - size / 2);

            this.ctx.moveTo(x, y);
            this.ctx.lineTo(x + direction.x * size, y);

            this.ctx.moveTo(x, y);
            this.ctx.lineTo(x + direction.x * size, y + size / 2);
        } else {
            // Vertical direction
            this.ctx.moveTo(x, y);
            this.ctx.lineTo(x - size / 2, y + direction.y * size);

            this.ctx.moveTo(x, y);
            this.ctx.lineTo(x, y + direction.y * size);

            this.ctx.moveTo(x, y);
            this.ctx.lineTo(x + size / 2, y + direction.y * size);
        }

        this.ctx.stroke();
    }

    /**
     * Draw one notation
     */
    drawOneMark(x, y, direction) {
        const size = this.styles.relationship.arrowSize;

        this.ctx.beginPath();
        this.ctx.strokeStyle = this.styles.relationship.lineColor;
        this.ctx.lineWidth = this.styles.relationship.lineWidth;

        // Perpendicular line indicating "one"
        if (direction.x !== 0) {
            // Horizontal direction - draw vertical line
            this.ctx.moveTo(x + direction.x * size / 2, y - size / 2);
            this.ctx.lineTo(x + direction.x * size / 2, y + size / 2);
        } else {
            // Vertical direction - draw horizontal line  
            this.ctx.moveTo(x - size / 2, y + direction.y * size / 2);
            this.ctx.lineTo(x + size / 2, y + direction.y * size / 2);
        }

        this.ctx.stroke();
    }

    /**
     * Calculate table height based on columns
     */
    calculateTableHeight(table) {
        const tableStyles = this.getTableStyles(table);
        return tableStyles.headerHeight +
            table.columns.length * tableStyles.rowHeight +
            tableStyles.padding;
    }

    /**
     * Draw a single table
     */
    drawTable(table) {
        const pos = this.tablePositions.get(table.name);
        if (!pos) return;

        // Get effective styles for this table
        const tableStyles = this.getTableStyles(table);

        const width = tableStyles.width;
        const height = this.calculateTableHeight(table);
        const radius = tableStyles.borderRadius;

        // Draw shadow
        this.ctx.save();
        this.ctx.shadowColor = tableStyles.shadow;
        this.ctx.shadowBlur = 10;
        this.ctx.shadowOffsetX = 0;
        this.ctx.shadowOffsetY = 4;

        // Draw body background
        this.ctx.fillStyle = tableStyles.bodyBg;
        this.roundRect(pos.x, pos.y, width, height, radius);
        this.ctx.fill();
        this.ctx.restore();

        // Draw border
        this.ctx.strokeStyle = tableStyles.border;
        this.ctx.lineWidth = 1;
        this.roundRect(pos.x, pos.y, width, height, radius);
        this.ctx.stroke();

        // Draw header
        this.ctx.save();
        this.ctx.beginPath();
        this.ctx.moveTo(pos.x + radius, pos.y);
        this.ctx.lineTo(pos.x + width - radius, pos.y);
        this.ctx.arcTo(pos.x + width, pos.y, pos.x + width, pos.y + radius, radius);
        this.ctx.lineTo(pos.x + width, pos.y + tableStyles.headerHeight);
        this.ctx.lineTo(pos.x, pos.y + tableStyles.headerHeight);
        this.ctx.lineTo(pos.x, pos.y + radius);
        this.ctx.arcTo(pos.x, pos.y, pos.x + radius, pos.y, radius);
        this.ctx.closePath();
        this.ctx.fillStyle = tableStyles.headerBg;
        this.ctx.fill();
        this.ctx.restore();

        // Draw table name
        this.ctx.fillStyle = tableStyles.headerText;
        const fontFamily = tableStyles.fontFamily && tableStyles.fontFamily !== 'system' 
            ? tableStyles.fontFamily 
            : this.getFontFamily();
        this.ctx.font = `bold ${tableStyles.headerFontSize}px ${fontFamily}`;
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(
            table.name,
            pos.x + width / 2,
            pos.y + tableStyles.headerHeight / 2
        );

        // Draw columns
        let y = pos.y + tableStyles.headerHeight;

        for (const column of table.columns) {
            this.drawColumn(column, pos.x, y, width, tableStyles);
            y += tableStyles.rowHeight;
        }
    }

    /**
     * Draw a column row
     */
    drawColumn(column, x, y, width, tableStyles = null) {
        const styles = tableStyles || this.styles.table;
        const padding = styles.padding;
        const rowHeight = styles.rowHeight;

        // Draw separator line
        const rowLineColor = styles.rowLineColor || styles.border;
        const rowLineWidth = styles.rowLineWidth || 0.5;
        this.ctx.strokeStyle = rowLineColor;
        this.ctx.lineWidth = rowLineWidth;
        this.ctx.beginPath();
        this.ctx.moveTo(x, y);
        this.ctx.lineTo(x + width, y);
        this.ctx.stroke();

        // Draw icons for PK/FK
        let iconOffset = padding;

        if (column.primaryKey) {
            this.drawKeyIcon(x + iconOffset, y + rowHeight / 2, this.styles.column.pkColor);
            iconOffset += 20;
        }

        if (column.foreignKey) {
            this.drawFKIcon(x + iconOffset, y + rowHeight / 2, this.styles.column.fkColor);
            iconOffset += 20;
        }

        // Draw column name
        this.ctx.fillStyle = styles.bodyText;
        const fontFamily = styles.fontFamily && styles.fontFamily !== 'system' 
            ? styles.fontFamily 
            : this.getFontFamily();
        const fontSize = styles.fontSize || this.styles.table.fontSize;
        this.ctx.font = `${fontSize}px ${fontFamily}`;
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'middle';

        const maxNameWidth = width - iconOffset - 70;
        let displayName = column.name;
        if (this.ctx.measureText(displayName).width > maxNameWidth) {
            while (this.ctx.measureText(displayName + '...').width > maxNameWidth && displayName.length > 0) {
                displayName = displayName.slice(0, -1);
            }
            displayName += '...';
        }

        this.ctx.fillText(displayName, x + iconOffset, y + rowHeight / 2);

        // Draw type
        this.ctx.fillStyle = this.styles.column.typeColor;
        this.ctx.font = `${this.styles.table.fontSize - 1}px ${this.getFontFamily()}`;
        this.ctx.textAlign = 'right';
        this.ctx.fillText(column.type, x + width - padding, y + rowHeight / 2);
    }

    /**
     * Draw primary key icon
     */
    drawKeyIcon(x, y, color) {
        this.ctx.save();
        this.ctx.fillStyle = color;
        this.ctx.font = '12px serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText('🔑', x, y);
        this.ctx.restore();
    }

    /**
     * Draw foreign key icon
     */
    drawFKIcon(x, y, color) {
        this.ctx.save();
        this.ctx.fillStyle = color;
        this.ctx.font = 'bold 10px sans-serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';

        // Draw FK badge
        const badgeWidth = 18;
        const badgeHeight = 14;
        this.ctx.fillStyle = color;
        this.roundRect(x - badgeWidth / 2, y - badgeHeight / 2, badgeWidth, badgeHeight, 3);
        this.ctx.fill();

        this.ctx.fillStyle = '#FFFFFF';
        this.ctx.fillText('FK', x, y + 1);
        this.ctx.restore();
    }

    /**
     * Draw a rounded rectangle path
     */
    roundRect(x, y, width, height, radius) {
        this.ctx.beginPath();
        this.ctx.moveTo(x + radius, y);
        this.ctx.lineTo(x + width - radius, y);
        this.ctx.arcTo(x + width, y, x + width, y + radius, radius);
        this.ctx.lineTo(x + width, y + height - radius);
        this.ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
        this.ctx.lineTo(x + radius, y + height);
        this.ctx.arcTo(x, y + height, x, y + height - radius, radius);
        this.ctx.lineTo(x, y + radius);
        this.ctx.arcTo(x, y, x + radius, y, radius);
        this.ctx.closePath();
    }

    /**
     * Export canvas to PNG
     */
    exportToPNG() {
        // Create a temporary canvas with white background
        const tempCanvas = document.createElement('canvas');
        const tempCtx = tempCanvas.getContext('2d');

        // Calculate bounds of all tables
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

        for (const [tableName, pos] of this.tablePositions) {
            const table = this.tables.find(t => t.name === tableName);
            if (!table) continue;

            const height = this.calculateTableHeight(table);
            minX = Math.min(minX, pos.x);
            minY = Math.min(minY, pos.y);
            maxX = Math.max(maxX, pos.x + this.styles.table.width);
            maxY = Math.max(maxY, pos.y + height);
        }

        const padding = 40;
        const width = (maxX - minX + padding * 2) * this.zoom;
        const height = (maxY - minY + padding * 2) * this.zoom;

        tempCanvas.width = width;
        tempCanvas.height = height;

        // Draw white background
        tempCtx.fillStyle = '#FFFFFF';
        tempCtx.fillRect(0, 0, width, height);

        // Draw the diagram
        tempCtx.save();
        tempCtx.translate(-minX * this.zoom + padding, -minY * this.zoom + padding);
        tempCtx.scale(this.zoom, this.zoom);

        // Temporarily switch context
        const originalCtx = this.ctx;
        this.ctx = tempCtx;

        this.drawRelationships();
        for (const table of this.tables) {
            this.drawTable(table);
        }

        this.ctx = originalCtx;
        tempCtx.restore();

        // Download
        const link = document.createElement('a');
        link.download = 'database-diagram.png';
        link.href = tempCanvas.toDataURL('image/png');
        link.click();
    }

    /**
     * Resize canvas to fit container
     */
    resize(width, height) {
        const dpr = window.devicePixelRatio || 1;
        this.canvas.width = width * dpr;
        this.canvas.height = height * dpr;
        this.canvas.style.width = width + 'px';
        this.canvas.style.height = height + 'px';
        this.ctx.scale(dpr, dpr);
        this.render();
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ERDiagramRenderer;
}
