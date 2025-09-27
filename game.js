// js/game.js

import { createBoard, highlightPath, renderPiecesOnBoard, clearBoardHighlights } from './board.js';
import { Player } from './player.js';
import { Piece } from './piece.js';
import { UIManager } from './ui.js';

class LudoGame {
    constructor() {
        this.players = [];
        this.currentPlayerIndex = 0;
        this.diceValue = 0;
        this.boardCells = []; // This will store the generated board cells
        this.gameStarted = false;
        this.safeSpots = [1, 9, 14, 22, 27, 35, 40, 48, 53]; // Example safe spot indices
        this.startCells = {
            red: 0,    // Path index for red start
            blue: 13,  // Path index for blue start
            green: 26, // Path index for green start
            yellow: 39 // Path index for yellow start
        };
        this.homeEntryCells = {
            red: 51,
            blue: 12,
            green: 25,
            yellow: 38
        };
        this.playerColors = ['red', 'blue', 'green', 'yellow', 'purple', 'orange']; // Available colors

        this.ui = new UIManager();

        // Bind event listeners
        document.getElementById('start-game-btn').addEventListener('click', () => this.startGame());
        document.getElementById('roll-dice-btn').addEventListener('click', () => this.rollDice());
        document.getElementById('restart-game-btn').addEventListener('click', () => this.resetGame());

        this.ui.setupColorSelection(this.playerColors, (playerIndex, color) => this.assignPlayerColor(playerIndex, color));
        document.getElementById('num-players').addEventListener('change', (event) => {
            const num = parseInt(event.target.value);
            this.ui.updatePlayerColorPickers(num);
        });
        // Initial setup of color pickers
        this.ui.updatePlayerColorPickers(2);
    }

    assignPlayerColor(playerIndex, color) {
        if (!this.players[playerIndex]) {
            this.players[playerIndex] = { color: color };
        } else {
            this.players[playerIndex].color = color;
        }
        console.log(`Player ${playerIndex + 1} assigned color: ${color}`);
    }

    startGame() {
        const numPlayers = parseInt(document.getElementById('num-players').value);
        this.players = [];
        const chosenColors = this.ui.getChosenColors();

        if (chosenColors.length !== numPlayers) {
            this.ui.displayMessage("Please select a unique color for each player.", "error");
            return;
        }

        // Validate unique colors
        const uniqueColors = new Set(chosenColors);
        if (uniqueColors.size !== numPlayers) {
            this.ui.displayMessage("Please select unique colors for all players.", "error");
            return;
        }


        for (let i = 0; i < numPlayers; i++) {
            const playerColor = chosenColors[i];
            const startCellIndex = this.startCells[playerColor];
            const homeEntryCellIndex = this.homeEntryCells[playerColor];
            this.players.push(new Player(i, playerColor, startCellIndex, homeEntryCellIndex));
        }

        this.ui.hideScreen('setup-screen');
        this.ui.showScreen('game-screen');
        this.boardCells = createBoard(this.players); // Generate the board based on players
        this.gameStarted = true;
        this.currentPlayerIndex = 0; // Start with the first player
        this.ui.updateCurrentPlayer(this.players[this.currentPlayerIndex].color);
        this.ui.displayMessage(`It's ${this.players[this.currentPlayerIndex].color}'s turn. Roll the dice!`);
        renderPiecesOnBoard(this.players);
    }

    rollDice() {
        if (!this.gameStarted) return;

        this.diceValue = Math.floor(Math.random() * 6) + 1;
        this.ui.updateDiceDisplay(this.diceValue);
        this.ui.displayMessage(`${this.players[this.currentPlayerIndex].color} rolled a ${this.diceValue}.`);

        // Logic for moving pieces
        const currentPlayer = this.players[this.currentPlayerIndex];
        const movablePieces = currentPlayer.getMovablePieces(this.diceValue);

        clearBoardHighlights(); // Clear previous highlights

        if (movablePieces.length === 0) {
            this.ui.displayMessage("No pieces can move. Next turn.");
            setTimeout(() => this.nextTurn(), 1500);
            return;
        }

        if (movablePieces.length === 1) {
            this.movePiece(movablePieces[0]);
        } else {
            // Highlight pieces that can move and wait for player selection
            movablePieces.forEach(piece => {
                const pieceElement = document.getElementById(`piece-${piece.id}`);
                if (pieceElement) {
                    pieceElement.classList.add('active'); // Add a visual active state
                    pieceElement.onclick = () => {
                        clearBoardHighlights(); // Clear highlights before moving
                        this.movePiece(piece);
                    };
                }
            });
            this.ui.displayMessage("Select a piece to move.");
            // Optionally, highlight potential paths
            movablePieces.forEach(piece => {
                highlightPath(piece, this.diceValue, this.boardCells, currentPlayer.color);
            });
        }
    }

    movePiece(piece) {
        const currentPlayer = this.players[this.currentPlayerIndex];
        const oldPosition = piece.position;
        const newPosition = piece.calculateNewPosition(this.diceValue);

        // Remove active state and click handler from all pieces
        currentPlayer.pieces.forEach(p => {
            const elem = document.getElementById(`piece-${p.id}`);
            if (elem) {
                elem.classList.remove('active');
                elem.onclick = null;
            }
        });
        clearBoardHighlights();


        // Check if the piece is trying to enter the home path
        const isEnteringHomePath = currentPlayer.checkIfEnteringHomePath(piece, this.diceValue);

        if (isEnteringHomePath) {
            piece.moveToHomePath(this.diceValue, currentPlayer.color);
        } else {
            piece.move(this.diceValue, currentPlayer.color);
        }


        // Handle piece "eating" logic
        const targetCellId = piece.currentCellId;
        const piecesOnTargetCell = this.getAllPiecesOnCell(targetCellId).filter(p => p.id !== piece.id);

        let wasSafeSpot = false;
        // Check if the target cell is a safe spot for any player's main path
        const pathIndex = piece.pathHistory[piece.pathHistory.length - 1]; // Get the current index on the main path
        if (this.safeSpots.includes(pathIndex) && !piece.isHomePath) {
            wasSafeSpot = true;
        }


        piecesOnTargetCell.forEach(otherPiece => {
            // A piece cannot be eaten if it's on a safe spot, or if it's in its own home path
            if (!wasSafeSpot && otherPiece.color !== piece.color && !otherPiece.isHomePath) {
                otherPiece.goBackToBase(); // Send the other piece back to its base
                this.ui.displayMessage(`${piece.color} ate ${otherPiece.color}'s piece!`);
                renderPiecesOnBoard(this.players); // Re-render to show piece moved back
                // Current player gets an extra turn for eating
                this.ui.displayMessage(`${piece.color} gets an extra turn!`);
                this.diceValue = 0; // Reset dice to prevent immediate re-roll logic
                this.ui.updateDiceDisplay('');
                renderPiecesOnBoard(this.players); // Update positions
                return; // Don't proceed to nextTurn, current player gets another turn
            }
        });


        renderPiecesOnBoard(this.players); // Update positions

        // Check for win condition
        if (currentPlayer.hasWon()) {
            this.endGame(currentPlayer);
            return;
        }

        // Logic for extra turn on rolling 6 or eating a piece
        if (this.diceValue === 6) {
            this.ui.displayMessage(`${currentPlayer.color} rolled a 6 and gets another turn!`);
            this.diceValue = 0; // Reset dice for next roll
            this.ui.updateDiceDisplay('');
            // Do not call nextTurn()
        } else {
            this.nextTurn();
        }
    }

    getAllPiecesOnCell(cellId) {
        const allPieces = [];
        this.players.forEach(player => {
            player.pieces.forEach(piece => {
                if (piece.currentCellId === cellId) {
                    allPieces.push(piece);
                }
            });
        });
        return allPieces;
    }


    nextTurn() {
        this.currentPlayerIndex = (this.currentPlayerIndex + 1) % this.players.length;
        const nextPlayer = this.players[this.currentPlayerIndex];
        this.ui.updateCurrentPlayer(nextPlayer.color);
        this.ui.displayMessage(`It's ${nextPlayer.color}'s turn. Roll the dice!`);
        this.diceValue = 0;
        this.ui.updateDiceDisplay('');
    }

    endGame(winner) {
        this.gameStarted = false;
        this.ui.showScreen('game-over-screen');
        this.ui.setWinnerMessage(`${winner.color} player wins!`);
    }

    resetGame() {
        this.players = [];
        this.currentPlayerIndex = 0;
        this.diceValue = 0;
        this.boardCells = [];
        this.gameStarted = false;
        document.getElementById('ludo-board').innerHTML = ''; // Clear board
        this.ui.updateDiceDisplay('');
        this.ui.displayMessage('');
        this.ui.updateCurrentPlayer('');
        this.ui.hideScreen('game-over-screen');
        this.ui.showScreen('setup-screen');
        this.ui.resetColorSelection(); // Reset UI for setup screen
    }
}

// Initialize the game when the DOM is fully loaded
document.addEventListener('DOMContentLoaded', () => {
    new LudoGame();
});