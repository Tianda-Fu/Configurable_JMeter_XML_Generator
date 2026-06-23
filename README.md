# JMeter XML Generator

A static React application for building JMeter 5.x-compatible `.jmx` files from API request settings, extracted parameters, thread settings, assertions, and command-line overrides.

## Features

- Configure protocol, HTTP method, target API URL, headers, payload, and optional Basic Authentication.
- Extract parameters from URL query values, headers, auth fields, and JSON/XML payload leaf fields.
- Classify parameters as Fixed Value, Environment Variable, Command-line Parameter, CSV Data Parameter, Dynamic Function Parameter, or Enum Parameter.
- Configure thread count, ramp-up, loop count, startup delay, and duration, with optional JMeter `__P` parameterization.
- Add Response Code, Response Text, JSON Path, XPath, and Response Time assertions.
- Generate and download a complete `.jmx` test plan.
- Preview the XML, export/import the app configuration, and copy an editable JMeter CLI command.

## Requirements

- Node.js 20 or newer.
- Apache JMeter 5.x to run the generated `.jmx` file.

## Development

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

After the server starts, Vite prints the local web address in the terminal. It usually looks like this:

```text
Local:   http://localhost:5173/
Network: use --host to expose
```

Open the `Local` URL in your browser. If port `5173` is already in use, Vite automatically chooses another port, such as `5174`; use the exact URL printed in the terminal.

To force a specific local host and port:

```bash
npm run dev -- --host 127.0.0.1 --port 5173
```

Then open:

```text
http://127.0.0.1:5173/
```

If you started the server in another terminal and need to find the local port on Windows PowerShell, run:

```powershell
Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -ge 5173 -and $_.LocalPort -le 5190 } | Select-Object LocalAddress,LocalPort,OwningProcess
```

To see which command owns a listed process:

```powershell
Get-Process -Id <OwningProcess>
```

You can also check the common Vite address directly:

```powershell
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5173
```

Stop the development server with `Ctrl+C` in the terminal where it is running.

## Production Build

```bash
npm run build
```

The optimized static files are generated in `dist/`.

Preview the production build locally:

```bash
npm run preview
```

Vite prints a preview URL the same way, for example:

```text
Local:   http://localhost:4173/
```

Open the printed `Local` URL to test the optimized production build.

## Static Deployment

Deploy the contents of `dist/` to any static hosting service, such as Nginx, Apache HTTP Server, GitHub Pages, Netlify, or an internal artifact server.

For Nginx, a minimal server can point directly at the built directory:

```nginx
server {
  listen 80;
  server_name jmeter-generator.example.com;
  root /var/www/jmeter-xml-generator/dist;
  index index.html;

  location / {
    try_files $uri $uri/ /index.html;
  }
}
```

## Running Generated Plans

After downloading `generated-plan.jmx`, run it with JMeter CLI:

```bash
jmeter -n -t generated-plan.jmx -l results.jtl -e -o report -Jthreads=10 -JrampUp=30 -Jparam=value
```

If CSV parameters are enabled, create the CSV file shown in the app before running the command. The first line should contain column names matching the generated variable names.

## Security Notes

The app runs entirely in the browser and does not send data to a backend. Exported configuration JSON can include plaintext Basic Auth credentials, so treat exported files as sensitive.
