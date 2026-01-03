package com.example.arenashooter.controller;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.example.arenashooter.dto.LoginRequest;
import com.example.arenashooter.dto.PlayerProfileDto;
import com.example.arenashooter.service.AuthService;

@RestController
@RequestMapping("/api")
public class AuthController {
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public PlayerProfileDto login(@RequestBody LoginRequest request) {
        return authService.login(request);
    }
}
