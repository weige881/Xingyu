import uvicorn

from .api import create_app

if __name__ == "__main__":
    app = create_app()
    port = int(app.state.db.env.get("XY_PORT", "4396"))
    uvicorn.run(
        app, host="127.0.0.1", port=port, access_log=False, log_level="warning", server_header=False
    )
