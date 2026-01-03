package com.example.arenashooter.service;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.example.arenashooter.dto.HealRequest;
import com.example.arenashooter.dto.InventorySyncRequest;
import com.example.arenashooter.dto.KillUpdateRequest;
import com.example.arenashooter.dto.PlayerProfileDto;
import com.example.arenashooter.dto.StatsUpdateRequest;
import com.example.arenashooter.dto.WeaponSwapRequest;
import com.example.arenashooter.entity.Inventory;
import com.example.arenashooter.entity.PlayerStats;
import com.example.arenashooter.entity.User;
import com.example.arenashooter.repository.InventoryRepository;
import com.example.arenashooter.repository.PlayerStatsRepository;
import com.example.arenashooter.repository.UserRepository;

@Service
public class GameService {
    private final UserRepository userRepository;
    private final PlayerStatsRepository playerStatsRepository;
    private final InventoryRepository inventoryRepository;
    private final ProfileMapper profileMapper;

    public GameService(UserRepository userRepository,
                       PlayerStatsRepository playerStatsRepository,
                       InventoryRepository inventoryRepository,
                       ProfileMapper profileMapper) {
        this.userRepository = userRepository;
        this.playerStatsRepository = playerStatsRepository;
        this.inventoryRepository = inventoryRepository;
        this.profileMapper = profileMapper;
    }

    public PlayerProfileDto startGame(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
        PlayerStats stats = playerStatsRepository.findByUserId(userId)
                .orElseGet(() -> createDefaultStats(user));
        Inventory inventory = inventoryRepository.findByUserId(userId)
                .orElseGet(() -> createDefaultInventory(user));
        return profileMapper.toProfile(user, inventory, stats);
    }

    public PlayerProfileDto handleKill(KillUpdateRequest request) {
        PlayerStats stats = playerStatsRepository.findByUserId(request.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Stats not found"));
        stats.setTotalKills(stats.getTotalKills() + 1);
        stats.setHighScore(Math.max(stats.getHighScore(), request.getScoreGain()));
        playerStatsRepository.save(stats);
        Inventory inventory = inventoryRepository.findByUserId(request.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Inventory not found"));
        User user = stats.getUser();
        return profileMapper.toProfile(user, inventory, stats);
    }

    public PlayerProfileDto updateStats(StatsUpdateRequest request) {
        PlayerStats stats = playerStatsRepository.findByUserId(request.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Stats not found"));
        stats.setTotalKills(Math.max(stats.getTotalKills(), request.getTotalKills()));
        stats.setHighScore(Math.max(stats.getHighScore(), request.getHighScore()));
        stats.setHealth(clamp(request.getHealth(), 0, 100));
        playerStatsRepository.save(stats);
        Inventory inventory = inventoryRepository.findByUserId(request.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Inventory not found"));
        return profileMapper.toProfile(stats.getUser(), inventory, stats);
    }

    public PlayerProfileDto healPlayer(HealRequest request) {
        PlayerStats stats = playerStatsRepository.findByUserId(request.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Stats not found"));
        stats.setHealth(clamp(stats.getHealth() + request.getHealAmount(), 0, 100));
        playerStatsRepository.save(stats);
        Inventory inventory = inventoryRepository.findByUserId(request.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Inventory not found"));
        return profileMapper.toProfile(stats.getUser(), inventory, stats);
    }

    public PlayerProfileDto swapWeapons(WeaponSwapRequest request) {
        Inventory inventory = inventoryRepository.findByUserId(request.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Inventory not found"));
        inventory.setPrimaryWeapon(request.getPrimaryWeapon());
        inventory.setSecondaryWeapon(request.getSecondaryWeapon());
        inventoryRepository.save(inventory);
        PlayerStats stats = playerStatsRepository.findByUserId(request.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Stats not found"));
        User user = inventory.getUser();
        return profileMapper.toProfile(user, inventory, stats);
    }

    public PlayerProfileDto syncInventory(InventorySyncRequest request) {
        Inventory inventory = inventoryRepository.findByUserId(request.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Inventory not found"));
        inventory.setPrimaryWeapon(request.getPrimaryWeapon());
        inventory.setSecondaryWeapon(request.getSecondaryWeapon());
        inventory.setFirstAidCount(request.getFirstAidCount());
        inventory.setMedkitCount(request.getMedkitCount());
        inventory.setBoostCount(request.getBoostCount());
        inventory.setHelmetLevel(request.getHelmetLevel());
        inventory.setVestLevel(request.getVestLevel());
        inventoryRepository.save(inventory);
        PlayerStats stats = playerStatsRepository.findByUserId(request.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Stats not found"));
        return profileMapper.toProfile(inventory.getUser(), inventory, stats);
    }

    private PlayerStats createDefaultStats(User user) {
        PlayerStats stats = new PlayerStats();
        stats.setUser(user);
        stats.setHighScore(0);
        stats.setTotalKills(0);
        stats.setHealth(100);
        return playerStatsRepository.save(stats);
    }

    private Inventory createDefaultInventory(User user) {
        Inventory inventory = new Inventory();
        inventory.setUser(user);
        inventory.setPrimaryWeapon("AKM");
        inventory.setSecondaryWeapon("UZI");
        inventory.setFirstAidCount(1);
        inventory.setMedkitCount(0);
        inventory.setBoostCount(1);
        inventory.setHelmetLevel(1);
        inventory.setVestLevel(1);
        return inventoryRepository.save(inventory);
    }

    private int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }
}
