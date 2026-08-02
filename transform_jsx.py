from pathlib import Path

src = Path(r"e:\My_Infinity_Projects\research-writing-assistant (1).jsx")
dst = Path(r"e:\My_Infinity_Projects\app.browser.jsx")
text = src.read_text(encoding="utf-8")
text = text.replace('import React, { useState, useRef, useEffect } from "react";', 'const { useState, useRef, useEffect } = React;')
text = text.replace('export default function ResearchWritingAssistant() {', 'window.ResearchWritingAssistant = function ResearchWritingAssistant() {')
dst.write_text(text, encoding="utf-8")
print(f"Created {dst}")
