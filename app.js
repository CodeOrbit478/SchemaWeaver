/**
 * SchemaWeaver - Main Application
 */

document.addEventListener('DOMContentLoaded', () => {
    // Initialize components
    const canvas = document.getElementById('diagramCanvas');
    const container = document.getElementById('diagramContainer');
    const schemaInput = document.getElementById('schemaInput');
    const generateBtn = document.getElementById('generateBtn');
    const clearBtn = document.getElementById('clearBtn');
    const exampleBtn = document.getElementById('exampleBtn');
    const exportBtn = document.getElementById('exportBtn');
    const zoomInBtn = document.getElementById('zoomInBtn');
    const zoomOutBtn = document.getElementById('zoomOutBtn');
    const resetZoomBtn = document.getElementById('resetZoomBtn');
    const resetLinesBtn = document.getElementById('resetLinesBtn');
    const zoomLevel = document.getElementById('zoomLevel');
    const emptyState = document.getElementById('emptyState');

    // Check if essential elements exist
    if (!exampleBtn) {
        console.error('Example button not found!');
    } else {
        console.log('Example button found successfully');
    }
    if (!document.getElementById('resizeHandle')) {
        console.error('Resize handle not found!');
    } else {
        console.log('Resize handle found successfully');
    }

    // Initialize parser, renderer, and SQL generator
    let parser = null;
    try {
        if (typeof SchemaParser !== 'undefined') {
            parser = new SchemaParser();
            console.log('SchemaParser initialized successfully');
        } else {
            console.error('SchemaParser class not found - check if parser.js is loaded');
        }
    } catch (error) {
        console.error('Failed to initialize SchemaParser:', error);
    }
    
    const renderer = new ERDiagramRenderer(canvas);
    const sqlGenerator = new SQLGenerator();

    // Store current schema for SQL generation
    let currentSchema = null;
    let currentSQL = null;

    // Store table being edited
    let editingTableName = null;

    // Zoom change callback
    renderer.onZoomChange = (zoom) => {
        zoomLevel.textContent = Math.round(zoom * 100) + '%';
    };

    // Double-click callback for table editing
    renderer.onTableDoubleClick = (tableName, table) => {
        openTableEditModal(tableName, table);
    };

    /**
     * Resize canvas to fit container
     */
    function resizeCanvas() {
        const rect = container.getBoundingClientRect();
        renderer.resize(rect.width, rect.height);
    }

    // Initial resize
    resizeCanvas();

    // Resize on window resize
    window.addEventListener('resize', resizeCanvas);

    // ========== Panel Resize ==========
    const resizeHandle = document.getElementById('resizeHandle');
    const inputPanel = document.querySelector('.input-panel');
    
    if (!resizeHandle) {
        console.error('Resize handle element not found');
    } else if (!inputPanel) {
        console.error('Input panel element not found');
    } else {
        let isResizing = false;
        let startX = 0;
        let startWidth = 0;

        resizeHandle.addEventListener('mousedown', (e) => {
            isResizing = true;
            startX = e.clientX;
            startWidth = inputPanel.offsetWidth;
            resizeHandle.classList.add('dragging');
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';
            e.preventDefault();
        });

        document.addEventListener('mousemove', (e) => {
            if (!isResizing) return;

            const deltaX = e.clientX - startX;
            const newWidth = Math.min(Math.max(startWidth + deltaX, 250), 700);
            inputPanel.style.width = newWidth + 'px';

            // Trigger canvas resize
            resizeCanvas();
        });

        document.addEventListener('mouseup', () => {
            if (isResizing) {
                isResizing = false;
                resizeHandle.classList.remove('dragging');
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
            }
        });

        // Touch support for mobile
        resizeHandle.addEventListener('touchstart', (e) => {
            if (window.innerWidth <= 900) {
                // Vertical resize on mobile
                isResizing = true;
                startX = e.touches[0].clientY;
                startWidth = inputPanel.offsetHeight;
            } else {
                isResizing = true;
                startX = e.touches[0].clientX;
                startWidth = inputPanel.offsetWidth;
            }
            resizeHandle.classList.add('dragging');
            e.preventDefault();
        });

        document.addEventListener('touchmove', (e) => {
            if (!isResizing) return;

            if (window.innerWidth <= 900) {
                // Vertical resize on mobile
                const deltaY = e.touches[0].clientY - startX;
                const newHeight = Math.min(Math.max(startWidth + deltaY, 150), window.innerHeight * 0.7);
                inputPanel.style.height = newHeight + 'px';
            } else {
                const deltaX = e.touches[0].clientX - startX;
                const newWidth = Math.min(Math.max(startWidth + deltaX, 250), 700);
                inputPanel.style.width = newWidth + 'px';
            }

            resizeCanvas();
        });

        document.addEventListener('touchend', () => {
            if (isResizing) {
                isResizing = false;
                resizeHandle.classList.remove('dragging');
            }
        });
    }

    /**
     * Generate diagram from input
     */
    function generateDiagram() {
        const input = schemaInput.value.trim();

        if (!input) {
            alert('Please enter a schema description');
            return;
        }

        if (!parser) {
            alert('Parser not initialized properly. Please refresh the page.');
            return;
        }

        try {
            const schema = parser.parse(input);

            if (schema.tables.length === 0) {
                alert('No tables found in the input. Please check your syntax.');
                return;
            }

            // Store schema for SQL generation
            currentSchema = schema;

            // Clear previous positions to recalculate layout
            renderer.tablePositions.clear();

            // Hide empty state
            emptyState.style.display = 'none';
            canvas.style.display = 'block';

            // Render the schema
            renderer.renderSchema(schema);

            // Reset view to show all tables
            renderer.resetView();

        } catch (error) {
            console.error('Parse error:', error);
            alert('Error parsing schema: ' + error.message);
        }
    }

    /**
     * Clear input and diagram
     */
    function clearAll() {
        schemaInput.value = '';
        renderer.tables = [];
        renderer.relationships = [];
        renderer.tablePositions.clear();
        renderer.render();
        emptyState.style.display = 'flex';
        canvas.style.display = 'none';
        currentSchema = null;
        currentSQL = null;
    }

    /**
     * Load example schema
     */
    function loadExample() {
        console.log('Load example clicked');
        
        schemaInput.value = `Table Users
  id: integer, primary key
  email: varchar, unique
  username: varchar
  password_hash: varchar
  created_at: datetime
  updated_at: datetime

Table Posts
  id: integer, primary key
  title: varchar
  content: text
  status: varchar
  user_id: integer, foreign key -> Users.id
  created_at: datetime
  updated_at: datetime

Table Comments
  id: integer, primary key
  content: text
  user_id: integer, foreign key -> Users.id
  post_id: integer, foreign key -> Posts.id
  created_at: datetime

Table Tags
  id: integer, primary key
  name: varchar, unique
  slug: varchar, unique

Table PostTags
  id: integer, primary key
  post_id: integer, foreign key -> Posts.id
  tag_id: integer, foreign key -> Tags.id`;

        generateDiagram();
    }

    /**
     * Export diagram as PNG
     */
    function exportDiagram() {
        if (renderer.tables.length === 0) {
            alert('Please generate a diagram first');
            return;
        }
        renderer.exportToPNG();
    }

    /**
     * Zoom controls
     */
    function zoomIn() {
        renderer.setZoom(renderer.zoom * 1.2);
        zoomLevel.textContent = Math.round(renderer.zoom * 100) + '%';
    }

    function zoomOut() {
        renderer.setZoom(renderer.zoom / 1.2);
        zoomLevel.textContent = Math.round(renderer.zoom * 100) + '%';
    }

    function resetZoom() {
        renderer.resetView();
        zoomLevel.textContent = '100%';
    }

    function resetLines() {
        renderer.relationshipWaypoints.clear();
        renderer.render();
    }

    // ========== Table Edit Modal ==========
    const tableEditModal = document.getElementById('tableEditModal');
    const editTableName = document.getElementById('editTableName');
    const tableNameInput = document.getElementById('tableNameInput');
    const columnsContainer = document.getElementById('columnsContainer');
    const addColumnBtn = document.getElementById('addColumnBtn');
    const deleteTableBtn = document.getElementById('deleteTableBtn');
    const cancelTableEditBtn = document.getElementById('cancelTableEditBtn');
    const saveTableBtn = document.getElementById('saveTableBtn');
    const closeTableEditBtn = document.getElementById('closeTableEditBtn');

    // Table styling elements
    const tableHeaderBgColor = document.getElementById('tableHeaderBgColor');
    const tableHeaderBgColorText = document.getElementById('tableHeaderBgColorText');
    const tableHeaderTextColor = document.getElementById('tableHeaderTextColor');
    const tableHeaderTextColorText = document.getElementById('tableHeaderTextColorText');
    const tableBodyBgColor = document.getElementById('tableBodyBgColor');
    const tableBodyBgColorText = document.getElementById('tableBodyBgColorText');
    const tableBodyTextColor = document.getElementById('tableBodyTextColor');
    const tableBodyTextColorText = document.getElementById('tableBodyTextColorText');
    const tableBorderColor = document.getElementById('tableBorderColor');
    const tableBorderColorText = document.getElementById('tableBorderColorText');
    const tableRowLineColor = document.getElementById('tableRowLineColor');
    const tableRowLineColorText = document.getElementById('tableRowLineColorText');
    const tableFontFamily = document.getElementById('tableFontFamily');
    const tableHeaderFontSize = document.getElementById('tableHeaderFontSize');
    const tableBodyFontSize = document.getElementById('tableBodyFontSize');
    const tableRowLineWidth = document.getElementById('tableRowLineWidth');
    const resetTableStyleBtn = document.getElementById('resetTableStyleBtn');

    // Available data types
    const dataTypes = [
        'INTEGER', 'BIGINT', 'SMALLINT', 'VARCHAR', 'TEXT', 'CHAR',
        'BOOLEAN', 'DATE', 'DATETIME', 'TIMESTAMP', 'TIME',
        'FLOAT', 'DOUBLE', 'DECIMAL', 'NUMERIC', 'BLOB', 'JSON', 'UUID'
    ];

    /**
     * Open the table edit modal
     */
    function openTableEditModal(tableName, table) {
        editingTableName = tableName;
        editTableName.textContent = tableName;
        tableNameInput.value = tableName;

        // Populate columns
        renderColumnRows(table.columns);

        // Populate styling fields with table-specific styles or defaults
        populateTableStylingFields(table);

        // Initialize color sync for this modal session
        syncTableColorInputs();

        // Show modal
        tableEditModal.classList.add('active');
    }

    /**
     * Populate table styling fields with existing styles or global defaults
     */
    function populateTableStylingFields(table) {
        const styles = table.styles || {};
        const globalStyles = renderer.styles.table;

        // Header background
        const headerBg = styles.headerBg || globalStyles.headerBg;
        if (tableHeaderBgColor && tableHeaderBgColorText) {
            tableHeaderBgColor.value = headerBg;
            tableHeaderBgColorText.value = headerBg;
        }

        // Header text
        const headerText = styles.headerText || globalStyles.headerText;
        if (tableHeaderTextColor && tableHeaderTextColorText) {
            tableHeaderTextColor.value = headerText;
            tableHeaderTextColorText.value = headerText;
        }

        // Body background
        const bodyBg = styles.bodyBg || globalStyles.bodyBg;
        if (tableBodyBgColor && tableBodyBgColorText) {
            tableBodyBgColor.value = bodyBg;
            tableBodyBgColorText.value = bodyBg;
        }

        // Body text
        const bodyText = styles.bodyText || globalStyles.bodyText;
        if (tableBodyTextColor && tableBodyTextColorText) {
            tableBodyTextColor.value = bodyText;
            tableBodyTextColorText.value = bodyText;
        }

        // Border
        const border = styles.border || globalStyles.border;
        if (tableBorderColor && tableBorderColorText) {
            tableBorderColor.value = border;
            tableBorderColorText.value = border;
        }

        // Row line color
        const rowLineColor = styles.rowLineColor || globalStyles.border;
        if (tableRowLineColor && tableRowLineColorText) {
            tableRowLineColor.value = rowLineColor;
            tableRowLineColorText.value = rowLineColor;
        }

        // Font family
        if (tableFontFamily) {
            tableFontFamily.value = styles.fontFamily || '';
        }

        // Font sizes (show empty if using global)
        if (tableHeaderFontSize) {
            tableHeaderFontSize.value = styles.headerFontSize || '';
        }
        if (tableBodyFontSize) {
            tableBodyFontSize.value = styles.fontSize || '';
        }

        // Row line width
        if (tableRowLineWidth) {
            tableRowLineWidth.value = styles.rowLineWidth || '';
        }
    }

    /**
     * Render column rows in the edit modal
     */
    function renderColumnRows(columns) {
        if (!columnsContainer) {
            console.error('columnsContainer element not found!');
            return;
        }
        
        columnsContainer.innerHTML = '';

        if (!columns || columns.length === 0) {
            columnsContainer.innerHTML = '<div class="columns-empty">No columns. Click "Add Column" to add one.</div>';
            return;
        }

        columns.forEach((column, index) => {
            const row = createColumnRow(column, index);
            columnsContainer.appendChild(row);
        });
    }

    /**
     * Create a column row element
     */
    function createColumnRow(column, index) {
        const row = document.createElement('div');
        row.className = 'column-row';
        row.dataset.index = index;

        // Drag handle
        const dragHandle = document.createElement('span');
        dragHandle.className = 'drag-handle';
        dragHandle.innerHTML = '⋮⋮';
        dragHandle.title = 'Drag to reorder';

        // Column name input
        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.className = 'column-name';
        nameInput.value = column.name;
        nameInput.placeholder = 'Column name';

        // Type select
        const typeSelect = document.createElement('select');
        typeSelect.className = 'column-type';
        dataTypes.forEach(type => {
            const option = document.createElement('option');
            option.value = type;
            option.textContent = type;
            if (column.type === type) {
                option.selected = true;
            }
            typeSelect.appendChild(option);
        });

        // Options container
        const optionsContainer = document.createElement('div');
        optionsContainer.className = 'column-options';

        // Primary key checkbox
        const pkLabel = document.createElement('label');
        const pkCheckbox = document.createElement('input');
        pkCheckbox.type = 'checkbox';
        pkCheckbox.className = 'column-pk';
        pkCheckbox.checked = column.primaryKey || false;
        pkLabel.appendChild(pkCheckbox);
        pkLabel.appendChild(document.createTextNode(' PK'));

        // Unique checkbox
        const uniqueLabel = document.createElement('label');
        const uniqueCheckbox = document.createElement('input');
        uniqueCheckbox.type = 'checkbox';
        uniqueCheckbox.className = 'column-unique';
        uniqueCheckbox.checked = column.unique || false;
        uniqueLabel.appendChild(uniqueCheckbox);
        uniqueLabel.appendChild(document.createTextNode(' Unique'));

        // Nullable checkbox
        const nullLabel = document.createElement('label');
        const nullCheckbox = document.createElement('input');
        nullCheckbox.type = 'checkbox';
        nullCheckbox.className = 'column-nullable';
        nullCheckbox.checked = column.nullable !== false;
        nullLabel.appendChild(nullCheckbox);
        nullLabel.appendChild(document.createTextNode(' Null'));

        optionsContainer.appendChild(pkLabel);
        optionsContainer.appendChild(uniqueLabel);
        optionsContainer.appendChild(nullLabel);

        // Delete button
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'btn-delete-column';
        deleteBtn.innerHTML = '&times;';
        deleteBtn.title = 'Delete column';
        deleteBtn.onclick = () => {
            row.remove();
            // Show empty state if no columns left
            if (columnsContainer.children.length === 0) {
                columnsContainer.innerHTML = '<div class="columns-empty">No columns. Click "Add Column" to add one.</div>';
            }
        };

        row.appendChild(dragHandle);
        row.appendChild(nameInput);
        row.appendChild(typeSelect);
        row.appendChild(optionsContainer);
        row.appendChild(deleteBtn);

        return row;
    }

    /**
     * Add a new column row
     */
    function addNewColumn() {
        // Remove empty state if present
        const emptyState = columnsContainer.querySelector('.columns-empty');
        if (emptyState) {
            emptyState.remove();
        }

        const newColumn = {
            name: '',
            type: 'VARCHAR',
            primaryKey: false,
            unique: false,
            nullable: true
        };

        const index = columnsContainer.children.length;
        const row = createColumnRow(newColumn, index);
        columnsContainer.appendChild(row);

        // Focus the name input
        row.querySelector('.column-name').focus();
    }

    /**
     * Get columns from the modal form
     */
    function getColumnsFromForm() {
        const columns = [];
        const rows = columnsContainer.querySelectorAll('.column-row');

        rows.forEach(row => {
            const name = row.querySelector('.column-name').value.trim();
            if (!name) return; // Skip empty column names

            const column = {
                name: name,
                type: row.querySelector('.column-type').value,
                primaryKey: row.querySelector('.column-pk').checked,
                unique: row.querySelector('.column-unique').checked,
                nullable: row.querySelector('.column-nullable').checked
            };

            columns.push(column);
        });

        return columns;
    }

    /**
     * Get table styling data from the modal form
     */
    function getTableStylingFromForm() {
        const styles = {};
        const globalStyles = renderer.styles.table;

        // Only save values that are different from global styles
        if (tableHeaderBgColor.value !== globalStyles.headerBg) {
            styles.headerBg = tableHeaderBgColor.value;
        }
        if (tableHeaderTextColor.value !== globalStyles.headerText) {
            styles.headerText = tableHeaderTextColor.value;
        }
        if (tableBodyBgColor.value !== globalStyles.bodyBg) {
            styles.bodyBg = tableBodyBgColor.value;
        }
        if (tableBodyTextColor.value !== globalStyles.bodyText) {
            styles.bodyText = tableBodyTextColor.value;
        }
        if (tableBorderColor.value !== globalStyles.border) {
            styles.border = tableBorderColor.value;
        }

        // Row line color (separate from border)
        if (tableRowLineColor && tableRowLineColor.value !== globalStyles.border) {
            styles.rowLineColor = tableRowLineColor.value;
        }

        // Font family (empty string means use global)
        if (tableFontFamily.value && tableFontFamily.value !== '') {
            styles.fontFamily = tableFontFamily.value;
        }

        // Font sizes (empty string means use global)
        if (tableHeaderFontSize.value && tableHeaderFontSize.value !== '') {
            styles.headerFontSize = parseInt(tableHeaderFontSize.value);
        }
        if (tableBodyFontSize.value && tableBodyFontSize.value !== '') {
            styles.fontSize = parseInt(tableBodyFontSize.value);
        }

        // Row line width
        if (tableRowLineWidth && tableRowLineWidth.value && tableRowLineWidth.value !== '') {
            styles.rowLineWidth = parseFloat(tableRowLineWidth.value);
        }

        return styles;
    }

    /**
     * Save table changes
     */
    function saveTableChanges() {
        if (!currentSchema || !editingTableName) return;

        const newTableName = tableNameInput.value.trim();
        if (!newTableName) {
            alert('Please enter a table name');
            return;
        }

        const columns = getColumnsFromForm();
        if (columns.length === 0) {
            alert('Please add at least one column');
            return;
        }

        // Find and update the table
        const tableIndex = currentSchema.tables.findIndex(t => t.name === editingTableName);
        if (tableIndex === -1) return;

        const oldTableName = editingTableName;

        // Update table
        currentSchema.tables[tableIndex].name = newTableName;
        currentSchema.tables[tableIndex].columns = columns;

        // Collect and save table styling
        const tableStyles = getTableStylingFromForm();
        if (Object.keys(tableStyles).length > 0) {
            currentSchema.tables[tableIndex].styles = tableStyles;
        } else {
            // Remove styles property if no custom styles
            delete currentSchema.tables[tableIndex].styles;
        }

        // Update relationships if table name changed
        if (oldTableName !== newTableName) {
            currentSchema.relationships.forEach(rel => {
                if (rel.from === oldTableName) {
                    rel.from = newTableName;
                }
                if (rel.to === oldTableName) {
                    rel.to = newTableName;
                }
            });

            // Update table position
            const pos = renderer.tablePositions.get(oldTableName);
            if (pos) {
                renderer.tablePositions.delete(oldTableName);
                renderer.tablePositions.set(newTableName, pos);
            }

            // Update waypoints
            const waypointsToUpdate = [];
            renderer.relationshipWaypoints.forEach((value, key) => {
                if (key.includes(oldTableName)) {
                    waypointsToUpdate.push({ oldKey: key, value });
                }
            });
            waypointsToUpdate.forEach(({ oldKey, value }) => {
                renderer.relationshipWaypoints.delete(oldKey);
                const newKey = oldKey.replace(oldTableName, newTableName);
                renderer.relationshipWaypoints.set(newKey, value);
            });
        }

        // Update renderer data
        renderer.tables = currentSchema.tables;
        renderer.relationships = currentSchema.relationships;

        // Re-render
        renderer.render();

        // Update schema text
        updateSchemaText();

        // Close modal
        closeTableEditModal();
    }

    /**
     * Delete the current table
     */
    function deleteTable() {
        if (!currentSchema || !editingTableName) return;

        if (!confirm(`Are you sure you want to delete the table "${editingTableName}"?`)) {
            return;
        }

        // Remove table
        currentSchema.tables = currentSchema.tables.filter(t => t.name !== editingTableName);

        // Remove relationships involving this table
        currentSchema.relationships = currentSchema.relationships.filter(
            rel => rel.from !== editingTableName && rel.to !== editingTableName
        );

        // Remove position
        renderer.tablePositions.delete(editingTableName);

        // Remove waypoints involving this table
        const keysToDelete = [];
        renderer.relationshipWaypoints.forEach((value, key) => {
            if (key.includes(editingTableName)) {
                keysToDelete.push(key);
            }
        });
        keysToDelete.forEach(key => renderer.relationshipWaypoints.delete(key));

        // Update renderer
        renderer.tables = currentSchema.tables;
        renderer.relationships = currentSchema.relationships;

        // Check if any tables left
        if (currentSchema.tables.length === 0) {
            emptyState.style.display = 'flex';
            canvas.style.display = 'none';
        } else {
            renderer.render();
        }

        // Update schema text
        updateSchemaText();

        // Close modal
        closeTableEditModal();
    }

    /**
     * Update the schema text in the input textarea
     */
    function updateSchemaText() {
        if (!currentSchema) return;

        let text = '';
        currentSchema.tables.forEach((table, index) => {
            if (index > 0) text += '\n';
            text += `Table ${table.name}\n`;

            table.columns.forEach(column => {
                text += `  ${column.name}: ${column.type.toLowerCase()}`;

                const modifiers = [];
                if (column.primaryKey) modifiers.push('primary key');
                if (column.unique && !column.primaryKey) modifiers.push('unique');
                if (column.foreignKey) {
                    modifiers.push(`foreign key -> ${column.foreignKey.table}.${column.foreignKey.column}`);
                }

                if (modifiers.length > 0) {
                    text += ', ' + modifiers.join(', ');
                }
                text += '\n';
            });
        });

        schemaInput.value = text.trim();
    }

    /**
     * Close the table edit modal
     */
    function closeTableEditModal() {
        tableEditModal.classList.remove('active');
        editingTableName = null;
    }

    // Table edit event listeners
    addColumnBtn.addEventListener('click', addNewColumn);
    saveTableBtn.addEventListener('click', saveTableChanges);
    deleteTableBtn.addEventListener('click', deleteTable);
    cancelTableEditBtn.addEventListener('click', closeTableEditModal);
    closeTableEditBtn.addEventListener('click', closeTableEditModal);

    // Close table edit modal on outside click
    tableEditModal.addEventListener('click', (e) => {
        if (e.target === tableEditModal) {
            closeTableEditModal();
        }
    });

    // Close table edit modal on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && tableEditModal.classList.contains('active')) {
            closeTableEditModal();
        }
    });

    // Table styling event listeners
    if (resetTableStyleBtn) {
        resetTableStyleBtn.addEventListener('click', resetTableStyling);
    }

    // ========== Settings Modal ==========
    const settingsModal = document.getElementById('settingsModal');
    const settingsBtn = document.getElementById('settingsBtn');
    const closeSettingsBtn = document.getElementById('closeSettingsBtn');
    const resetSettingsBtn = document.getElementById('resetSettingsBtn');
    const applySettingsBtn = document.getElementById('applySettingsBtn');

    // Color inputs
    const colorInputs = {
        headerBg: { color: document.getElementById('headerBgColor'), text: document.getElementById('headerBgColorText') },
        headerText: { color: document.getElementById('headerTextColor'), text: document.getElementById('headerTextColorText') },
        bodyBg: { color: document.getElementById('bodyBgColor'), text: document.getElementById('bodyBgColorText') },
        bodyText: { color: document.getElementById('bodyTextColor'), text: document.getElementById('bodyTextColorText') },
        border: { color: document.getElementById('borderColor'), text: document.getElementById('borderColorText') },
        line: { color: document.getElementById('lineColor'), text: document.getElementById('lineColorText') },
        pk: { color: document.getElementById('pkColor'), text: document.getElementById('pkColorText') },
        fk: { color: document.getElementById('fkColor'), text: document.getElementById('fkColorText') },
        type: { color: document.getElementById('typeColor'), text: document.getElementById('typeColorText') }
    };

    // Other inputs
    const fontFamilySelect = document.getElementById('fontFamily');
    const headerFontSizeInput = document.getElementById('headerFontSize');
    const bodyFontSizeInput = document.getElementById('bodyFontSize');
    const tableWidthInput = document.getElementById('tableWidth');
    const borderRadiusInput = document.getElementById('borderRadius');
    const lineWidthInput = document.getElementById('lineWidth');

    // Default styles
    const defaultStyles = {
        table: {
            headerBg: '#4F46E5',
            headerText: '#FFFFFF',
            bodyBg: '#FFFFFF',
            bodyText: '#1F2937',
            border: '#E5E7EB',
            borderRadius: 8,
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
            typeColor: '#6B7280'
        },
        relationship: {
            lineColor: '#9CA3AF',
            lineWidth: 2
        }
    };

    // Style presets
    const stylePresets = {
        default: { ...defaultStyles },
        dark: {
            table: {
                headerBg: '#1F2937',
                headerText: '#F9FAFB',
                bodyBg: '#374151',
                bodyText: '#F3F4F6',
                border: '#4B5563',
                borderRadius: 8,
                width: 220,
                headerHeight: 36,
                rowHeight: 28,
                padding: 12,
                fontSize: 13,
                headerFontSize: 14,
                fontFamily: 'system'
            },
            column: {
                pkColor: '#FBBF24',
                fkColor: '#60A5FA',
                typeColor: '#9CA3AF'
            },
            relationship: {
                lineColor: '#6B7280',
                lineWidth: 2
            }
        },
        blueprint: {
            table: {
                headerBg: '#1E3A5F',
                headerText: '#FFFFFF',
                bodyBg: '#0F172A',
                bodyText: '#E2E8F0',
                border: '#334155',
                borderRadius: 4,
                width: 220,
                headerHeight: 36,
                rowHeight: 28,
                padding: 12,
                fontSize: 13,
                headerFontSize: 14,
                fontFamily: 'Courier New, monospace'
            },
            column: {
                pkColor: '#FBBF24',
                fkColor: '#38BDF8',
                typeColor: '#94A3B8'
            },
            relationship: {
                lineColor: '#38BDF8',
                lineWidth: 1.5
            }
        },
        pastel: {
            table: {
                headerBg: '#A78BFA',
                headerText: '#FFFFFF',
                bodyBg: '#FDF4FF',
                bodyText: '#581C87',
                border: '#E9D5FF',
                borderRadius: 12,
                width: 220,
                headerHeight: 36,
                rowHeight: 28,
                padding: 12,
                fontSize: 13,
                headerFontSize: 14,
                fontFamily: 'system'
            },
            column: {
                pkColor: '#F472B6',
                fkColor: '#818CF8',
                typeColor: '#A855F7'
            },
            relationship: {
                lineColor: '#C4B5FD',
                lineWidth: 2
            }
        },
        monochrome: {
            table: {
                headerBg: '#000000',
                headerText: '#FFFFFF',
                bodyBg: '#FFFFFF',
                bodyText: '#000000',
                border: '#000000',
                borderRadius: 0,
                width: 220,
                headerHeight: 36,
                rowHeight: 28,
                padding: 12,
                fontSize: 13,
                headerFontSize: 14,
                fontFamily: 'system'
            },
            column: {
                pkColor: '#000000',
                fkColor: '#666666',
                typeColor: '#999999'
            },
            relationship: {
                lineColor: '#000000',
                lineWidth: 1
            }
        }
    };

    /**
     * Sync color picker and text input
     */
    function syncColorInputs() {
        Object.values(colorInputs).forEach(({ color, text }) => {
            color.addEventListener('input', () => {
                text.value = color.value.toUpperCase();
            });
            text.addEventListener('input', () => {
                const val = text.value;
                if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
                    color.value = val;
                }
            });
            text.addEventListener('blur', () => {
                // Ensure valid format on blur
                if (!/^#[0-9A-Fa-f]{6}$/.test(text.value)) {
                    text.value = color.value.toUpperCase();
                }
            });
        });
    }

    /**
     * Sync table styling color inputs
     */
    function syncTableColorInputs() {
        const tableColorPairs = [
            { color: tableHeaderBgColor, text: tableHeaderBgColorText },
            { color: tableHeaderTextColor, text: tableHeaderTextColorText },
            { color: tableBodyBgColor, text: tableBodyBgColorText },
            { color: tableBodyTextColor, text: tableBodyTextColorText },
            { color: tableBorderColor, text: tableBorderColorText },
            { color: tableRowLineColor, text: tableRowLineColorText }
        ];

        tableColorPairs.forEach(({ color, text }) => {
            // Skip if elements don't exist
            if (!color || !text) return;
            color.addEventListener('input', () => {
                text.value = color.value.toUpperCase();
            });
            text.addEventListener('input', () => {
                const val = text.value;
                if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
                    color.value = val;
                }
            });
            text.addEventListener('blur', () => {
                // Ensure valid format on blur
                if (!/^#[0-9A-Fa-f]{6}$/.test(text.value)) {
                    text.value = color.value.toUpperCase();
                }
            });
        });
    }

    /**
     * Reset table styling to global defaults
     */
    function resetTableStyling() {
        const globalStyles = renderer.styles.table;
        
        // Add null checks for all elements
        if (tableHeaderBgColor && tableHeaderBgColorText) {
            tableHeaderBgColor.value = globalStyles.headerBg;
            tableHeaderBgColorText.value = globalStyles.headerBg;
        }
        if (tableHeaderTextColor && tableHeaderTextColorText) {
            tableHeaderTextColor.value = globalStyles.headerText;
            tableHeaderTextColorText.value = globalStyles.headerText;
        }
        if (tableBodyBgColor && tableBodyBgColorText) {
            tableBodyBgColor.value = globalStyles.bodyBg;
            tableBodyBgColorText.value = globalStyles.bodyBg;
        }
        if (tableBodyTextColor && tableBodyTextColorText) {
            tableBodyTextColor.value = globalStyles.bodyText;
            tableBodyTextColorText.value = globalStyles.bodyText;
        }
        if (tableBorderColor && tableBorderColorText) {
            tableBorderColor.value = globalStyles.border;
            tableBorderColorText.value = globalStyles.border;
        }
        if (tableRowLineColor && tableRowLineColorText) {
            tableRowLineColor.value = globalStyles.border;
            tableRowLineColorText.value = globalStyles.border;
        }
        if (tableFontFamily) {
            tableFontFamily.value = '';
        }
        if (tableHeaderFontSize) {
            tableHeaderFontSize.value = '';
        }
        if (tableBodyFontSize) {
            tableBodyFontSize.value = '';
        }
        if (tableRowLineWidth) {
            tableRowLineWidth.value = '';
        }
    }

    /**
     * Open settings modal
     */
    function openSettingsModal() {
        // Load current renderer styles into form
        loadStylesIntoForm(renderer.styles);
        settingsModal.classList.add('active');
    }

    /**
     * Close settings modal
     */
    function closeSettingsModal() {
        settingsModal.classList.remove('active');
    }

    /**
     * Load styles into form inputs
     */
    function loadStylesIntoForm(styles) {
        // Colors
        colorInputs.headerBg.color.value = styles.table.headerBg;
        colorInputs.headerBg.text.value = styles.table.headerBg.toUpperCase();
        colorInputs.headerText.color.value = styles.table.headerText;
        colorInputs.headerText.text.value = styles.table.headerText.toUpperCase();
        colorInputs.bodyBg.color.value = styles.table.bodyBg;
        colorInputs.bodyBg.text.value = styles.table.bodyBg.toUpperCase();
        colorInputs.bodyText.color.value = styles.table.bodyText;
        colorInputs.bodyText.text.value = styles.table.bodyText.toUpperCase();
        colorInputs.border.color.value = styles.table.border;
        colorInputs.border.text.value = styles.table.border.toUpperCase();
        colorInputs.line.color.value = styles.relationship.lineColor;
        colorInputs.line.text.value = styles.relationship.lineColor.toUpperCase();
        colorInputs.pk.color.value = styles.column.pkColor;
        colorInputs.pk.text.value = styles.column.pkColor.toUpperCase();
        colorInputs.fk.color.value = styles.column.fkColor;
        colorInputs.fk.text.value = styles.column.fkColor.toUpperCase();
        colorInputs.type.color.value = styles.column.typeColor;
        colorInputs.type.text.value = styles.column.typeColor.toUpperCase();

        // Typography
        fontFamilySelect.value = styles.table.fontFamily || 'system';
        headerFontSizeInput.value = styles.table.headerFontSize;
        bodyFontSizeInput.value = styles.table.fontSize;

        // Dimensions
        tableWidthInput.value = styles.table.width;
        borderRadiusInput.value = styles.table.borderRadius;
        lineWidthInput.value = styles.relationship.lineWidth;
    }

    /**
     * Get styles from form inputs
     */
    function getStylesFromForm() {
        return {
            table: {
                headerBg: colorInputs.headerBg.color.value,
                headerText: colorInputs.headerText.color.value,
                bodyBg: colorInputs.bodyBg.color.value,
                bodyText: colorInputs.bodyText.color.value,
                border: colorInputs.border.color.value,
                borderRadius: parseInt(borderRadiusInput.value) || 8,
                shadow: 'rgba(0, 0, 0, 0.1)',
                width: parseInt(tableWidthInput.value) || 220,
                headerHeight: 36,
                rowHeight: 28,
                padding: 12,
                fontSize: parseInt(bodyFontSizeInput.value) || 13,
                headerFontSize: parseInt(headerFontSizeInput.value) || 14,
                fontFamily: fontFamilySelect.value
            },
            column: {
                pkColor: colorInputs.pk.color.value,
                fkColor: colorInputs.fk.color.value,
                typeColor: colorInputs.type.color.value,
                iconSize: 14
            },
            relationship: {
                lineColor: colorInputs.line.color.value,
                lineWidth: parseFloat(lineWidthInput.value) || 2,
                arrowSize: 10
            }
        };
    }

    /**
     * Apply settings to renderer
     */
    function applySettings() {
        const newStyles = getStylesFromForm();
        renderer.updateStyles(newStyles);
        renderer.render();
        closeSettingsModal();
    }

    /**
     * Reset settings to default
     */
    function resetSettings() {
        loadStylesIntoForm(defaultStyles);
    }

    /**
     * Apply a style preset
     */
    function applyPreset(presetName) {
        const preset = stylePresets[presetName];
        if (preset) {
            loadStylesIntoForm(preset);
        }
    }

    // Initialize color input sync
    syncColorInputs();

    // Settings event listeners
    settingsBtn.addEventListener('click', openSettingsModal);
    closeSettingsBtn.addEventListener('click', closeSettingsModal);
    resetSettingsBtn.addEventListener('click', resetSettings);
    applySettingsBtn.addEventListener('click', applySettings);

    // Preset buttons
    document.querySelectorAll('[data-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
            applyPreset(btn.dataset.preset);
        });
    });

    // Close settings modal on outside click
    settingsModal.addEventListener('click', (e) => {
        if (e.target === settingsModal) {
            closeSettingsModal();
        }
    });

    // Close settings modal on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && settingsModal.classList.contains('active')) {
            closeSettingsModal();
        }
    });

    // Event listeners with error checking
    if (generateBtn) generateBtn.addEventListener('click', generateDiagram);
    if (clearBtn) clearBtn.addEventListener('click', clearAll);
    if (exampleBtn) {
        console.log('Setting up example button listener');
        exampleBtn.addEventListener('click', loadExample);
    }
    if (exportBtn) exportBtn.addEventListener('click', exportDiagram);
    if (zoomInBtn) zoomInBtn.addEventListener('click', zoomIn);
    if (zoomOutBtn) zoomOutBtn.addEventListener('click', zoomOut);
    if (resetZoomBtn) resetZoomBtn.addEventListener('click', resetZoom);
    if (resetLinesBtn) resetLinesBtn.addEventListener('click', resetLines);

    // Keyboard shortcut: Ctrl/Cmd + Enter to generate
    schemaInput.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            generateDiagram();
        }
    });

    // Auto-generate on significant input changes (debounced)
    let debounceTimer;
    schemaInput.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            const input = schemaInput.value.trim();
            // Only auto-generate if there's substantial content
            if (input.length > 50 && input.includes('Table')) {
                // Don't auto-generate, just validate
            }
        }, 1000);
    });

    // ========== SQL Generation ==========

    // SQL Modal elements
    const sqlModal = document.getElementById('sqlModal');
    const generateSQLBtn = document.getElementById('generateSQLBtn');
    const closeModalBtn = document.getElementById('closeModalBtn');
    const sqlDialect = document.getElementById('sqlDialect');
    const includeCreate = document.getElementById('includeCreate');
    const includeInsert = document.getElementById('includeInsert');
    const regenerateSQLBtn = document.getElementById('regenerateSQLBtn');
    const sqlOutput = document.getElementById('sqlOutput');
    const copySQLBtn = document.getElementById('copySQLBtn');
    const downloadSQLBtn = document.getElementById('downloadSQLBtn');
    const sqlTabs = document.querySelectorAll('.sql-tab');

    let currentTab = 'combined';

    /**
     * Generate SQL and show modal
     */
    function generateSQL() {
        // First ensure we have a schema
        if (!currentSchema) {
            const input = schemaInput.value.trim();
            if (!input) {
                alert('Please enter a schema description first');
                return;
            }
            try {
                currentSchema = parser.parse(input);
                if (currentSchema.tables.length === 0) {
                    alert('No tables found in the input. Please check your syntax.');
                    return;
                }
            } catch (error) {
                alert('Error parsing schema: ' + error.message);
                return;
            }
        }

        // Generate SQL
        updateSQL();

        // Show modal
        sqlModal.classList.add('active');
    }

    /**
     * Update SQL output based on current options
     */
    function updateSQL() {
        if (!currentSchema) return;

        const dialect = sqlDialect.value;
        currentSQL = sqlGenerator.generate(currentSchema, dialect);

        displaySQL();
    }

    /**
     * Display SQL based on current tab
     */
    function displaySQL() {
        if (!currentSQL) return;

        let output = '';

        if (currentTab === 'combined') {
            if (includeCreate.checked && includeInsert.checked) {
                output = currentSQL.combined;
            } else if (includeCreate.checked) {
                output = currentSQL.createStatements;
            } else if (includeInsert.checked) {
                output = currentSQL.insertStatements;
            }
        } else if (currentTab === 'create') {
            output = currentSQL.createStatements;
        } else if (currentTab === 'insert') {
            output = currentSQL.insertStatements;
        }

        sqlOutput.textContent = output || '-- No SQL generated. Check your options.';
    }

    /**
     * Close SQL modal
     */
    function closeModal() {
        sqlModal.classList.remove('active');
    }

    /**
     * Copy SQL to clipboard
     */
    async function copySQL() {
        const text = sqlOutput.textContent;
        try {
            await navigator.clipboard.writeText(text);
            const originalText = copySQLBtn.textContent;
            copySQLBtn.textContent = 'Copied!';
            setTimeout(() => {
                copySQLBtn.textContent = originalText;
            }, 2000);
        } catch (err) {
            // Fallback for older browsers
            const textarea = document.createElement('textarea');
            textarea.value = text;
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            copySQLBtn.textContent = 'Copied!';
            setTimeout(() => {
                copySQLBtn.textContent = 'Copy to Clipboard';
            }, 2000);
        }
    }

    /**
     * Download SQL as file
     */
    function downloadSQL() {
        const text = sqlOutput.textContent;
        const dialect = sqlDialect.value;
        const blob = new Blob([text], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `schema_${dialect}.sql`;
        link.click();
        URL.revokeObjectURL(url);
    }

    /**
     * Handle tab switching
     */
    function switchTab(tab) {
        currentTab = tab;
        sqlTabs.forEach(t => {
            t.classList.toggle('active', t.dataset.tab === tab);
        });
        displaySQL();
    }

    // SQL Event listeners
    generateSQLBtn.addEventListener('click', generateSQL);
    closeModalBtn.addEventListener('click', closeModal);
    regenerateSQLBtn.addEventListener('click', updateSQL);
    copySQLBtn.addEventListener('click', copySQL);
    downloadSQLBtn.addEventListener('click', downloadSQL);

    sqlDialect.addEventListener('change', updateSQL);
    includeCreate.addEventListener('change', displaySQL);
    includeInsert.addEventListener('change', displaySQL);

    sqlTabs.forEach(tab => {
        tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    // Close modal on outside click
    sqlModal.addEventListener('click', (e) => {
        if (e.target === sqlModal) {
            closeModal();
        }
    });

    // Close modal on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && sqlModal.classList.contains('active')) {
            closeModal();
        }
    });

    // ========== Session Management ==========
    const SESSIONS_STORAGE_KEY = 'diagram_sessions';

    // Session modal elements
    const sessionsModal = document.getElementById('sessionsModal');
    const sessionsListEmpty = document.getElementById('sessionsListEmpty');
    const sessionsList = document.getElementById('sessionsList');
    const saveSessionBtn = document.getElementById('saveSessionBtn');
    const newSessionBtn = document.getElementById('newSessionBtn');
    const closeSessionsBtn = document.getElementById('closeSessionsBtn');
    const closeSessionsModalBtn = document.getElementById('closeSessionsModalBtn');

    // Session history dropdown elements
    const sessionHistoryBtn = document.getElementById('sessionHistoryBtn');
    const sessionHistoryDropdown = document.getElementById('sessionHistoryDropdown');
    const sessionDropdownEmpty = document.getElementById('sessionDropdownEmpty');
    const sessionDropdownList = document.getElementById('sessionDropdownList');

    // Rename modal elements
    const renameSessionModal = document.getElementById('renameSessionModal');
    const sessionNameInput = document.getElementById('sessionNameInput');
    const closeRenameSessionBtn = document.getElementById('closeRenameSessionBtn');
    const cancelRenameBtn = document.getElementById('cancelRenameBtn');
    const confirmRenameBtn = document.getElementById('confirmRenameBtn');

    // Session detail modal elements
    const sessionDetailModal = document.getElementById('sessionDetailModal');
    const sessionDetailName = document.getElementById('sessionDetailName');
    const sessionPromptHistory = document.getElementById('sessionPromptHistory');
    const closeSessionDetailBtn = document.getElementById('closeSessionDetailBtn');
    const loadSessionFromDetailBtn = document.getElementById('loadSessionFromDetailBtn');
    const closeSessionDetailModalBtn = document.getElementById('closeSessionDetailModalBtn');

    let renamingSessionId = null;
    let viewingSessionId = null;
    let currentSessionId = null;

    /**
     * Generate an auto-name for the session based on schema content
     */
    function generateSessionName(input) {
        const text = input || schemaInput.value.trim();
        if (!text) {
            return `Session ${new Date().toLocaleString()}`;
        }

        // Extract table names from the schema
        const tableMatches = text.match(/Table\s+(\w+)/gi);
        if (tableMatches && tableMatches.length > 0) {
            const tableNames = tableMatches
                .map(match => match.replace(/Table\s+/i, ''))
                .slice(0, 3); // Take first 3 table names

            if (tableMatches.length > 3) {
                return tableNames.join(', ') + ` (+${tableMatches.length - 3} more)`;
            }
            return tableNames.join(', ');
        }

        // Fallback to first few words of the input
        const words = text.split(/\s+/).slice(0, 5).join(' ');
        if (words.length > 30) {
            return words.substring(0, 30) + '...';
        }
        return words || `Session ${new Date().toLocaleString()}`;
    }

    /**
     * Get all saved sessions from file storage
     */
    async function getSavedSessions() {
        try {
            const response = await fetch('/api/sessions');
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return await response.json();
        } catch (e) {
            console.error('Error loading sessions:', e);
            return [];
        }
    }

    /**
     * Save session to file storage
     */
    async function saveSession(sessionData) {
        try {
            const url = sessionData.id ? `/api/sessions/${sessionData.id}` : '/api/sessions';
            const method = sessionData.id ? 'PUT' : 'POST';
            
            const response = await fetch(url, {
                method: method,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(sessionData)
            });
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const result = await response.json();
            return result.sessionId || sessionData.id;
        } catch (e) {
            console.error('Error saving session:', e);
            alert('Error saving session: ' + e.message);
            throw e;
        }
    }

    /**
     * Create a prompt entry with timestamp and output info
     */
    function createPromptEntry(promptText, outputInfo) {
        return {
            timestamp: new Date().toISOString(),
            prompt: promptText,
            output: outputInfo
        };
    }

    /**
     * Get output info from current schema
     */
    function getOutputInfo() {
        if (!currentSchema) return null;
        return {
            tableCount: currentSchema.tables.length,
            relationshipCount: currentSchema.relationships.length,
            tableNames: currentSchema.tables.map(t => t.name)
        };
    }

    /**
     * Save current session (creates new or updates existing)
     */
    async function saveCurrentSession() {
        const input = schemaInput.value.trim();
        if (!input) {
            alert('Please enter a schema definition before saving.');
            return;
        }

        try {
            // Check if we're updating an existing session
            if (currentSessionId) {
                // Get current session to update it
                const response = await fetch(`/api/sessions/${currentSessionId}`);
                let sessionData = null;
                
                if (response.ok) {
                    sessionData = await response.json();
                } else {
                    // Session not found, create new one
                    currentSessionId = null;
                }

                if (sessionData) {
                    // Update existing session
                    const outputInfo = getOutputInfo();

                    // Add prompt to history if it's different from the last one
                    if (!sessionData.prompts) {
                        sessionData.prompts = [];
                    }

                    const lastPrompt = sessionData.prompts[sessionData.prompts.length - 1];
                    if (!lastPrompt || lastPrompt.prompt !== input) {
                        sessionData.prompts.push(createPromptEntry(input, outputInfo));
                    }

                    sessionData.schemaText = input;
                    sessionData.updatedAt = new Date().toISOString();

                    // Update positions and waypoints
                    const positions = {};
                    renderer.tablePositions.forEach((pos, name) => {
                        positions[name] = pos;
                    });
                    const waypoints = {};
                    renderer.relationshipWaypoints.forEach((wp, key) => {
                        waypoints[key] = wp;
                    });

                    sessionData.positions = positions;
                    sessionData.waypoints = waypoints;
                    sessionData.zoom = renderer.zoom;
                    sessionData.pan = { x: renderer.panX, y: renderer.panY };
                    sessionData.styles = renderer.styles;

                    await saveSession(sessionData);

                    // Show confirmation
                    const originalText = saveSessionBtn.textContent;
                    saveSessionBtn.textContent = 'Saved!';
                    setTimeout(() => {
                        saveSessionBtn.textContent = originalText;
                    }, 1500);
                    return;
                }
            }

            // Create new session
            const sessionName = generateSessionName(input);
            const sessionId = Date.now().toString();
            const outputInfo = getOutputInfo();

            // Collect table positions
            const positions = {};
            renderer.tablePositions.forEach((pos, name) => {
                positions[name] = pos;
            });

            // Collect waypoints
            const waypoints = {};
            renderer.relationshipWaypoints.forEach((wp, key) => {
                waypoints[key] = wp;
            });

            const session = {
                id: sessionId,
                name: sessionName,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                schemaText: input,
                prompts: [createPromptEntry(input, outputInfo)],
                positions: positions,
                waypoints: waypoints,
                zoom: renderer.zoom,
                pan: { x: renderer.panX, y: renderer.panY },
                styles: renderer.styles
            };

            const savedSessionId = await saveSession(session);
            currentSessionId = savedSessionId;

            // Show confirmation
            const originalText = saveSessionBtn.textContent;
            saveSessionBtn.textContent = 'Saved!';
            setTimeout(() => {
                saveSessionBtn.textContent = originalText;
            }, 1500);
        } catch (error) {
            console.error('Error saving session:', error);
            // Error already shown in saveSession function
        }
    }

    /**
     * Start a new session (save current and clear)
     */
    function startNewSession() {
        const input = schemaInput.value.trim();

        // Save current session if there's content
        if (input && currentSessionId) {
            saveCurrentSession();
        } else if (input) {
            // Auto-save before starting new
            if (confirm('Save current work before starting a new session?')) {
                saveCurrentSession();
            }
        }

        // Clear everything
        schemaInput.value = '';
        renderer.tables = [];
        renderer.relationships = [];
        renderer.tablePositions.clear();
        renderer.relationshipWaypoints.clear();
        renderer.render();
        emptyState.style.display = 'flex';
        canvas.style.display = 'none';
        currentSchema = null;
        currentSQL = null;
        currentSessionId = null;

        // Reset zoom
        renderer.zoom = 1;
        renderer.panX = 0;
        renderer.panY = 0;
        zoomLevel.textContent = '100%';
    }

    /**
     * Load a session
     */
    function loadSession(sessionId) {
        const sessions = getSavedSessions();
        const session = sessions.find(s => s.id === sessionId);

        if (!session) {
            alert('Session not found.');
            return;
        }

        currentSessionId = sessionId;

        // Load schema text
        schemaInput.value = session.schemaText;

        // Parse and render the schema
        try {
            const schema = parser.parse(session.schemaText);
            currentSchema = schema;

            // Restore table positions
            renderer.tablePositions.clear();
            if (session.positions) {
                Object.entries(session.positions).forEach(([name, pos]) => {
                    renderer.tablePositions.set(name, pos);
                });
            }

            // Restore waypoints
            renderer.relationshipWaypoints.clear();
            if (session.waypoints) {
                Object.entries(session.waypoints).forEach(([key, wp]) => {
                    renderer.relationshipWaypoints.set(key, wp);
                });
            }

            // Restore zoom and pan
            if (session.zoom) {
                renderer.zoom = session.zoom;
                zoomLevel.textContent = Math.round(session.zoom * 100) + '%';
            }
            if (session.pan) {
                renderer.panX = session.pan.x;
                renderer.panY = session.pan.y;
            }

            // Restore styles
            if (session.styles) {
                renderer.updateStyles(session.styles);
            }

            // Render the schema
            emptyState.style.display = 'none';
            canvas.style.display = 'block';
            renderer.renderSchema(schema);

        } catch (error) {
            console.error('Error loading session:', error);
            alert('Error loading session: ' + error.message);
        }

        closeSessionsModal();
        closeSessionHistoryDropdown();
        closeSessionDetailModal();
    }

    /**
     * Delete a session
     */
    async function deleteSession(sessionId) {
        if (!confirm('Are you sure you want to delete this session?')) {
            return;
        }

        try {
            await deleteSessionFromStorage(sessionId);

            if (currentSessionId === sessionId) {
                currentSessionId = null;
            }

            await renderSessionsList();
            await renderSessionDropdown();
        } catch (error) {
            // Error already shown in deleteSessionFromStorage
        }
    }

    /**
     * Open rename session modal
     */
    function openRenameModal(sessionId, currentName) {
        renamingSessionId = sessionId;
        sessionNameInput.value = currentName;
        renameSessionModal.classList.add('active');
        sessionNameInput.focus();
        sessionNameInput.select();
    }

    /**
     * Close rename session modal
     */
    function closeRenameModal() {
        renameSessionModal.classList.remove('active');
        renamingSessionId = null;
        sessionNameInput.value = '';
    }

    /**
     * Confirm rename session
     */
    async function confirmRenameSession() {
        if (!renamingSessionId) return;

        const newName = sessionNameInput.value.trim();
        if (!newName) {
            alert('Please enter a session name.');
            return;
        }

        try {
            // Get the session to update
            const response = await fetch(`/api/sessions/${renamingSessionId}`);
            if (!response.ok) {
                throw new Error('Session not found');
            }

            const sessionData = await response.json();
            sessionData.name = newName;
            sessionData.updatedAt = new Date().toISOString();

            await saveSession(sessionData);
            await renderSessionsList();
            await renderSessionDropdown();
        } catch (error) {
            console.error('Error renaming session:', error);
            alert('Error renaming session: ' + error.message);
        }

        closeRenameModal();
    }

    /**
     * Render the sessions list in the modal
     */
    async function renderSessionsList() {
        const sessions = await getSavedSessions();

        if (sessions.length === 0) {
            sessionsListEmpty.style.display = 'flex';
            sessionsList.style.display = 'none';
            return;
        }

        sessionsListEmpty.style.display = 'none';
        sessionsList.style.display = 'flex';
        sessionsList.innerHTML = '';

        sessions.forEach(session => {
            const item = document.createElement('div');
            item.className = 'session-item';

            const date = new Date(session.createdAt);
            const dateStr = date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const promptCount = session.prompts ? session.prompts.length : 1;

            item.innerHTML = `
                <div class="session-info" data-session-id="${session.id}">
                    <div class="session-name">${escapeHtml(session.name)}</div>
                    <div class="session-date">${dateStr} - ${promptCount} prompt${promptCount !== 1 ? 's' : ''}</div>
                </div>
                <div class="session-actions">
                    <button class="btn-icon btn-view" data-session-id="${session.id}" title="View Details">&#128065;</button>
                    <button class="btn-icon btn-rename" data-session-id="${session.id}" data-session-name="${escapeHtml(session.name)}" title="Rename">&#9998;</button>
                    <button class="btn-icon btn-delete" data-session-id="${session.id}" title="Delete">&times;</button>
                </div>
            `;

            sessionsList.appendChild(item);
        });

        // Add event listeners for session items
        sessionsList.querySelectorAll('.session-info').forEach(info => {
            info.addEventListener('click', () => {
                loadSession(info.dataset.sessionId);
            });
        });

        sessionsList.querySelectorAll('.btn-view').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                openSessionDetailModal(btn.dataset.sessionId);
            });
        });

        sessionsList.querySelectorAll('.btn-rename').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                openRenameModal(btn.dataset.sessionId, btn.dataset.sessionName);
            });
        });

        sessionsList.querySelectorAll('.btn-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                deleteSession(btn.dataset.sessionId);
            });
        });
    }

    /**
     * Render the session history dropdown
     */
    async function renderSessionDropdown() {
        const sessions = await getSavedSessions();

        if (sessions.length === 0) {
            sessionDropdownEmpty.style.display = 'block';
            sessionDropdownList.style.display = 'none';
            return;
        }

        sessionDropdownEmpty.style.display = 'none';
        sessionDropdownList.style.display = 'block';
        sessionDropdownList.innerHTML = '';

        sessions.slice(0, 10).forEach(session => { // Show last 10 sessions
            const item = document.createElement('div');
            item.className = 'dropdown-item';

            const date = new Date(session.createdAt);
            const dateStr = date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            item.innerHTML = `
                <div class="dropdown-item-info" data-session-id="${session.id}">
                    <div class="dropdown-item-name">${escapeHtml(session.name)}</div>
                    <div class="dropdown-item-date">${dateStr}</div>
                </div>
                <div class="dropdown-item-actions">
                    <button class="btn-icon btn-view" data-session-id="${session.id}" title="View Details">&#128065;</button>
                    <button class="btn-icon btn-delete" data-session-id="${session.id}" title="Delete">&times;</button>
                </div>
            `;

            sessionDropdownList.appendChild(item);
        });

        // Add "View All" link if there are more sessions
        if (sessions.length > 10) {
            const viewAllItem = document.createElement('div');
            viewAllItem.className = 'dropdown-item dropdown-view-all';
            viewAllItem.innerHTML = `<span>View all ${sessions.length} sessions...</span>`;
            viewAllItem.addEventListener('click', () => {
                closeSessionHistoryDropdown();
                openSessionsModal();
            });
            sessionDropdownList.appendChild(viewAllItem);
        }

        // Add event listeners
        sessionDropdownList.querySelectorAll('.dropdown-item-info').forEach(info => {
            info.addEventListener('click', () => {
                loadSession(info.dataset.sessionId);
            });
        });

        sessionDropdownList.querySelectorAll('.btn-view').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                openSessionDetailModal(btn.dataset.sessionId);
            });
        });

        sessionDropdownList.querySelectorAll('.btn-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                deleteSession(btn.dataset.sessionId);
            });
        });
    }

    /**
     * Open session detail modal to view prompt history
     */
    async function openSessionDetailModal(sessionId) {
        try {
            const response = await fetch(`/api/sessions/${sessionId}`);
            if (!response.ok) {
                alert('Session not found');
                return;
            }
            const session = await response.json();

            viewingSessionId = sessionId;
            sessionDetailName.textContent = session.name;

        // Render prompt history
        sessionPromptHistory.innerHTML = '';

        const prompts = session.prompts || [{ timestamp: session.createdAt, prompt: session.schemaText, output: null }];

        if (prompts.length === 0) {
            sessionPromptHistory.innerHTML = '<div class="prompt-history-empty">No prompts recorded for this session.</div>';
        } else {
            prompts.forEach((entry, index) => {
                const promptEntry = document.createElement('div');
                promptEntry.className = 'prompt-entry';

                const date = new Date(entry.timestamp);
                const timeStr = date.toLocaleString();

                let outputHtml = '';
                if (entry.output) {
                    outputHtml = `
                        <div class="output-section">
                            <div class="prompt-label">Output</div>
                            <div class="output-summary">
                                <span class="output-badge tables">${entry.output.tableCount} table${entry.output.tableCount !== 1 ? 's' : ''}</span>
                                <span class="output-badge relationships">${entry.output.relationshipCount} relationship${entry.output.relationshipCount !== 1 ? 's' : ''}</span>
                            </div>
                        </div>
                    `;
                }

                promptEntry.innerHTML = `
                    <div class="prompt-header">
                        <span class="prompt-number">Prompt #${index + 1}</span>
                        <span class="prompt-timestamp">${timeStr}</span>
                    </div>
                    <div class="prompt-content">
                        <div class="prompt-label">Schema Input</div>
                        <div class="prompt-text">${escapeHtml(entry.prompt)}</div>
                        ${outputHtml}
                    </div>
                `;

                sessionPromptHistory.appendChild(promptEntry);
            });
        }

        closeSessionHistoryDropdown();
        sessionDetailModal.classList.add('active');
        } catch (error) {
            console.error('Error loading session details:', error);
            alert('Error loading session details: ' + error.message);
        }
    }

    /**
     * Close session detail modal
     */
    function closeSessionDetailModal() {
        sessionDetailModal.classList.remove('active');
        viewingSessionId = null;
    }

    /**
     * Open sessions modal
     */
    async function openSessionsModal() {
        await renderSessionsList();
        sessionsModal.classList.add('active');
    }

    /**
     * Close sessions modal
     */
    function closeSessionsModal() {
        sessionsModal.classList.remove('active');
    }

    // Session event listeners
    saveSessionBtn.addEventListener('click', saveCurrentSession);
    newSessionBtn.addEventListener('click', startNewSession);
    sessionHistoryBtn.addEventListener('click', toggleSessionHistoryDropdown);
    closeSessionsBtn.addEventListener('click', closeSessionsModal);
    closeSessionsModalBtn.addEventListener('click', closeSessionsModal);

    // Rename modal event listeners
    closeRenameSessionBtn.addEventListener('click', closeRenameModal);
    cancelRenameBtn.addEventListener('click', closeRenameModal);
    confirmRenameBtn.addEventListener('click', confirmRenameSession);

    // Session detail modal event listeners
    closeSessionDetailBtn.addEventListener('click', closeSessionDetailModal);
    closeSessionDetailModalBtn.addEventListener('click', closeSessionDetailModal);
    loadSessionFromDetailBtn.addEventListener('click', () => {
        if (viewingSessionId) {
            loadSession(viewingSessionId);
        }
    });

    // Close sessions modal on outside click
    sessionsModal.addEventListener('click', (e) => {
        if (e.target === sessionsModal) {
            closeSessionsModal();
        }
    });

    // Close rename modal on outside click
    renameSessionModal.addEventListener('click', (e) => {
        if (e.target === renameSessionModal) {
            closeRenameModal();
        }
    });

    // Close session detail modal on outside click
    sessionDetailModal.addEventListener('click', (e) => {
        if (e.target === sessionDetailModal) {
            closeSessionDetailModal();
        }
    });

    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
        if (!sessionHistoryBtn.contains(e.target) && !sessionHistoryDropdown.contains(e.target)) {
            closeSessionHistoryDropdown();
        }
    });

    // Handle Enter key in rename input
    sessionNameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            confirmRenameSession();
        }
    });

    // Close modals on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (renameSessionModal.classList.contains('active')) {
                closeRenameModal();
            } else if (sessionDetailModal.classList.contains('active')) {
                closeSessionDetailModal();
            } else if (sessionsModal.classList.contains('active')) {
                closeSessionsModal();
            }
            closeSessionHistoryDropdown();
        }
    });
});
