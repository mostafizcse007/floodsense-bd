"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { CRAFT_EASE } from "@/components/MotionPrimitives";

export default function Template({ children }: { children: React.ReactNode }) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <>{children}</>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: CRAFT_EASE }}
    >
      {children}
    </motion.div>
  );
}
