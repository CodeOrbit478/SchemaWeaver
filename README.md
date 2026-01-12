# SchemaWeaver

A web-based application that creates Entity-Relationship (ER) diagrams from text descriptions. Simply describe your database schema using a simple syntax or natural language, and generate professional-looking diagrams instantly.

![SchemaWeaver](https://via.placeholder.com/800x400?text=SchemaWeaver)

## Features

- **Text-to-Diagram**: Convert text descriptions into visual ER diagrams
- **Flexible Syntax**: Supports both structured syntax and natural language
- **Interactive Diagrams**: Drag tables to reposition, zoom in/out, pan around
- **Relationship Visualization**: Automatically detects and displays foreign key relationships with crow's foot notation
- **Draggable Waypoints**: Customize relationship line routing by dragging waypoint handles
- **Session Management**: Save, load, and manage multiple diagram sessions with file-based storage
- **Export to PNG**: Download your diagrams as PNG images
- **Table Styling**: Customize colors, fonts, and appearance for individual tables
- **Responsive Design**: Works on desktop and mobile devices

## Getting Started

### Running the Application

The application now includes a Node.js server for session storage functionality:

```bash
# Install dependencies
npm install

# Start the server (includes session storage API)
npm start
```

Then open `http://localhost:3000` in your browser.

### Session Storage

Sessions are automatically saved as JSON files in the `data/sessions/<session-name>/` directory structure under the project root. Each session includes:

- Schema definition
- Table positions and styling
- Relationship waypoint customizations
- Zoom and pan state
- Edit history and timestamps

### Alternative: Static File Serving

For basic usage without session storage, you can use:

```bash
npm run serve
```

This starts a static file server without the session management features.

## Usage

### Structured Syntax

Use the `Table` keyword followed by column definitions:

```
Table Users
  id: integer, primary key
  email: varchar, unique
  name: varchar
  created_at: datetime

Table Posts
  id: integer, primary key
  title: varchar
  content: text
  user_id: integer, foreign key -> Users.id
  created_at: datetime

Table Comments
  id: integer, primary key
  content: text
  user_id: integer, foreign key -> Users.id
  post_id: integer, foreign key -> Posts.id
```

### Column Properties

- **Data Types**: `integer`, `varchar`, `text`, `boolean`, `datetime`, `date`, `decimal`, `float`, `json`, `uuid`, etc.
- **Constraints**:
  - `primary key` or `pk` - marks as primary key
  - `unique` - adds unique constraint
  - `not null` or `required` - marks as non-nullable
  - `foreign key -> TableName.column` - creates a relationship

### Natural Language

You can also describe tables in plain English:

```
Create a users table with id, email, name, and timestamps
Create a posts table with id, title, content, and a reference to users
Create a comments table linking users and posts
```

### Relationship Detection

The parser automatically:
- Detects foreign keys from the `foreign key -> Table.column` syntax
- Infers relationships from column naming conventions (e.g., `user_id` → `Users` table)

## Keyboard Shortcuts

- **Ctrl/Cmd + Enter**: Generate diagram from input

## Diagram Interactions

- **Drag**: Click and drag tables to reposition them
- **Pan**: Click and drag on empty space to pan the view
- **Zoom**: Use mouse wheel or zoom buttons to zoom in/out

## Project Structure

```
SchemaWeaver/
├── index.html      # Main HTML file
├── styles.css      # Stylesheet
├── app.js          # Main application logic
├── parser.js       # Schema text parser
├── renderer.js     # Canvas-based ER diagram renderer
├── server.js       # Node.js server for session storage
├── package.json    # Project metadata
└── README.md       # This file
```

## Browser Support

- Chrome (recommended)
- Firefox
- Safari
- Edge

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

MIT License - feel free to use this project for any purpose.

## Acknowledgments

- Inspired by tools like dbdiagram.io and ERDPlus
- Built with vanilla JavaScript for simplicity and portability
