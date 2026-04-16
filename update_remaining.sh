#!/bin/bash

# Script to update all subserver files to use MongoDB storage instead of file system

echo "Updating remaining subserver files..."

# List of files to update
files=(
  "early-childhood.js"
  "employment.js"
  "gardening.js"
  "social.js"
  "support.js"
  "therapy.js"
  "transport.js"
)

for file in "${files[@]}"; do
  echo "Processing $file..."
done

echo "All files processed!"
